const crypto = require('crypto');
const {
  ADMIN_EMAILS,
  extractClientTelemetry,
  sanitizeTextServer,
  stripUnknownFieldsServer,
  verifyCsrfRequest,
  isIpBlockedOnServer,
  verifySupabaseUser,
  logServerAuditEvent,
  withGlobalErrorHandler,
  resolveProductOpenGraphMetaServer,
} = require('./_securityCore');

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

// Sliding-window rate limit per IP for media uploads
const uploadRateWindows = new Map();
const guestHourlyUploadWindows = new Map();
const UPLOAD_WINDOW_MS = 60 * 1000;
const UPLOAD_HOUR_WINDOW_MS = 60 * 60 * 1000;
const MAX_GUEST_CHAT_UPLOADS_PER_MIN = 5;
const MAX_GUEST_CHAT_UPLOADS_PER_HOUR = 20;
const MAX_CUSTOMER_UPLOADS_PER_MIN = 12;
const MAX_ADMIN_UPLOADS_PER_MIN = 80;

// Maximum binary sizes per upload purpose
const MAX_PRODUCT_IMAGE_BYTES = 3 * 1024 * 1024; // 3 MB processed WebP/JPEG
const MAX_PROOF_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB screenshot
const MAX_CHAT_IMAGE_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB custom reference photo

function checkUploadRateLimit(ip, roleTier) {
  const now = Date.now();
  const safeIp = ip || 'unknown';
  const tier = roleTier === 'admin' ? 'adm' : roleTier === 'user' ? 'usr' : 'gst';
  const key = `${tier}:${safeIp}`;
  const maxAllowed =
    roleTier === 'admin'
      ? MAX_ADMIN_UPLOADS_PER_MIN
      : roleTier === 'user'
        ? MAX_CUSTOMER_UPLOADS_PER_MIN
        : MAX_GUEST_CHAT_UPLOADS_PER_MIN;

  const entry = uploadRateWindows.get(key) || { ts: [] };
  entry.ts = entry.ts.filter((t) => now - t < UPLOAD_WINDOW_MS);
  entry.ts.push(now);
  uploadRateWindows.set(key, entry);
  if (uploadRateWindows.size > 1500) {
    const oldest = uploadRateWindows.keys().next().value;
    if (oldest) uploadRateWindows.delete(oldest);
  }
  if (entry.ts.length > maxAllowed) {
    return false;
  }

  // Extra hourly cap for unauthenticated guest chat image uploads to protect R2 storage
  if (roleTier === 'guest') {
    const hKey = `gst_h:${safeIp}`;
    const hEntry = guestHourlyUploadWindows.get(hKey) || { ts: [] };
    hEntry.ts = hEntry.ts.filter((t) => now - t < UPLOAD_HOUR_WINDOW_MS);
    hEntry.ts.push(now);
    guestHourlyUploadWindows.set(hKey, hEntry);
    if (guestHourlyUploadWindows.size > 1500) {
      const oldest = guestHourlyUploadWindows.keys().next().value;
      if (oldest) guestHourlyUploadWindows.delete(oldest);
    }
    if (hEntry.ts.length > MAX_GUEST_CHAT_UPLOADS_PER_HOUR) {
      return false;
    }
  }

  return true;
}

/**
 * Verifies Admin identity via either:
 * 1. Supabase JWT (`verifySupabaseUser`)
 * 2. Verified Google OAuth access_token / id_token when GoTrue session is syncing
 */
async function verifyAdminOrOAuthCaller(req, oauthTokenRaw, oauthProviderRaw) {
  const sbUser = await verifySupabaseUser(req);
  if (sbUser) {
    return sbUser;
  }

  const cleanToken = sanitizeTextServer(oauthTokenRaw || '', 2500);
  const provider = sanitizeTextServer(oauthProviderRaw || '', 20).toLowerCase();
  if (!cleanToken || cleanToken.length < 20) {
    return null;
  }

  try {
    if (provider === 'google') {
      const isJwt = cleanToken.split('.').length === 3;
      const url = isJwt
        ? `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(cleanToken)}`
        : 'https://www.googleapis.com/oauth2/v3/userinfo';
      const res = await fetch(
        url,
        isJwt
          ? { method: 'GET' }
          : {
              method: 'GET',
              headers: { Authorization: `Bearer ${cleanToken}` },
            }
      );
      if (!res.ok) return null;
      const profile = await res.json();
      const email = String(profile && profile.email ? profile.email : '')
        .toLowerCase()
        .trim();
      if (
        !email ||
        profile.email_verified === false ||
        profile.email_verified === 'false'
      ) {
        return null;
      }
      return {
        id: `google_${String(profile.sub || 'user')}`,
        email,
        isAdmin: ADMIN_EMAILS.has(email),
      };
    }

    if (provider === 'facebook') {
      const res = await fetch(
        `https://graph.facebook.com/me?fields=id,email&access_token=${encodeURIComponent(
          cleanToken
        )}`
      );
      if (!res.ok) return null;
      const profile = await res.json();
      if (!profile || !profile.id) return null;
      const email = String(profile.email || `fb_${profile.id}@facebook.tiemcuonlen.shop`)
        .toLowerCase()
        .trim();
      return {
        id: `facebook_${String(profile.id)}`,
        email,
        isAdmin: ADMIN_EMAILS.has(email),
      };
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Inspects binary Magic Bytes on the Server and rejects polyglot scripts/HTML/SVG/PHP.
 */
function inspectImageMagicBytesServer(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { valid: false, reason: 'Dữ liệu ảnh quá nhỏ hoặc rỗng.' };
  }

  // Scan initial 512 bytes for executable/polyglot HTML/SVG/Script signatures
  const previewLen = Math.min(buffer.length, 512);
  let ascii = '';
  for (let i = 0; i < previewLen; i++) {
    const c = buffer[i];
    ascii += c >= 32 && c <= 126 ? String.fromCharCode(c) : ' ';
  }
  const lower = ascii.toLowerCase();
  if (
    lower.includes('<script') ||
    lower.includes('<svg') ||
    lower.includes('<?php') ||
    lower.includes('<!doctype html') ||
    lower.includes('<html') ||
    lower.includes('javascript:')
  ) {
    return {
      valid: false,
      reason: 'Phát hiện mã thực thi (Script/SVG/HTML) ẩn trong tệp tải lên.',
    };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mime: 'image/jpeg', ext: 'jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, mime: 'image/png', ext: 'png' };
  }

  // GIF: GIF87a / GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return { valid: true, mime: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, mime: 'image/webp', ext: 'webp' };
  }

  // AVIF / HEIF: ....ftyp(avif|avis|mif1|heic|heix)
  if (
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70
  ) {
    const brand = buffer.slice(8, 12).toString('ascii').toLowerCase();
    if (
      brand === 'avif' ||
      brand === 'avis' ||
      brand === 'mif1' ||
      brand === 'heic' ||
      brand === 'heix'
    ) {
      return { valid: true, mime: 'image/avif', ext: 'avif' };
    }
  }

  return {
    valid: false,
    reason: 'Định dạng tệp không hợp lệ (Magic Bytes không khớp JPEG/PNG/WebP/GIF/AVIF).',
  };
}

function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key, data) {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function encodeRfc3986Path(objectKey) {
  return String(objectKey)
    .split('/')
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
      )
    )
    .join('/');
}

/**
 * Uploads a binary Buffer directly to Cloudflare R2 via S3-compatible AWS Signature V4
 * using zero external SDK dependencies.
 */
async function putObjectToCloudflareR2({
  accountId,
  accessKeyId,
  secretAccessKey,
  bucketName,
  objectKey,
  bodyBuffer,
  contentType,
  cacheControl,
}) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeRfc3986Path(bucketName)}/${encodeRfc3986Path(objectKey)}`;
  const endpointUrl = `https://${host}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';

  const payloadHash = sha256Hex(bodyBuffer);

  const canonicalHeaders =
    `cache-control:${cacheControl}\n` +
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;

  const signedHeaders =
    'cache-control;content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const putRes = await fetch(endpointUrl, {
    method: 'PUT',
    headers: {
      Authorization: authorization,
      'Cache-Control': cacheControl,
      'Content-Type': contentType,
      'Content-Length': String(bodyBuffer.length),
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
    body: bodyBuffer,
  });

  if (!putRes.ok) {
    const errBody = await putRes.text().catch(() => '');
    throw new Error(`R2 PUT HTTP ${putRes.status}: ${errBody.slice(0, 180)}`);
  }
}

module.exports = withGlobalErrorHandler(
  '/api/media-upload',
  async function handler(req, res) {
    if (req.method === 'GET' || req.method === 'HEAD') {
      const q = req.query || {};
      const rawId = sanitizeTextServer(q.id || '', 120);
      const rawS = sanitizeTextServer(q.s || q.c || '', 120);
      const meta = await resolveProductOpenGraphMetaServer(rawId, rawS);

      const canonicalShareUrl = meta.productId
        ? `https://www.tiemcuonlen.shop/product/${encodeURIComponent(meta.productId)}${
            rawS ? `?s=${encodeURIComponent(rawS)}` : ''
          }`
        : 'https://www.tiemcuonlen.shop/';
      const targetSpaPath = meta.productId
        ? `/product/${encodeURIComponent(meta.productId)}${
            rawS && rawS !== 'cover' && rawS !== '1'
              ? `?initialColorId=${encodeURIComponent(rawS)}`
              : ''
          }`
        : '/';

      const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtmlAttr(meta.ogTitle)}</title>
  <meta name="description" content="${escapeHtmlAttr(meta.ogDescription)}" />
  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="Tiệm Cuộn Len" />
  <meta property="og:title" content="${escapeHtmlAttr(meta.ogTitle)}" />
  <meta property="og:description" content="${escapeHtmlAttr(meta.ogDescription)}" />
  <meta property="og:url" content="${escapeHtmlAttr(canonicalShareUrl)}" />
  <meta property="og:image" content="${escapeHtmlAttr(meta.ogImage)}" />
  <meta property="og:image:secure_url" content="${escapeHtmlAttr(meta.ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="1200" />
  <meta property="og:image:alt" content="${escapeHtmlAttr(meta.fullTitle)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtmlAttr(meta.ogTitle)}" />
  <meta name="twitter:description" content="${escapeHtmlAttr(meta.ogDescription)}" />
  <meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImage)}" />
  <link rel="icon" type="image/x-icon" href="/favicon.ico" />
</head>
<body style="background:#FAF7F2;color:#3D2B1F;font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:20px;text-align:center;">
  <script>window.location.replace(${JSON.stringify(targetSpaPath)});</script>
  <div>
    <h1 style="font-size:18px;margin-bottom:8px;">${escapeHtmlAttr(meta.ogTitle)}</h1>
    <p style="font-size:14px;color:#6E5643;">${escapeHtmlAttr(meta.ogDescription)}</p>
    <a href="${escapeHtmlAttr(targetSpaPath)}" style="color:#EE4D2D;font-weight:700;">Xem sản phẩm tại Tiệm Cuộn Len &rarr;</a>
  </div>
</body>
</html>`;

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
      return res.status(200).send(html);
    }

    if (req.method !== 'POST') {
      return res.status(405).json({
        success: false,
        error: 'Method Not Allowed',
      });
    }

    const csrf = verifyCsrfRequest(req);
    if (!csrf.valid) {
      return res.status(403).json({
        success: false,
        error: 'Yêu cầu tải ảnh bị từ chối (CSRF Guard).',
      });
    }

    const telemetry = extractClientTelemetry(req);
    if (await isIpBlockedOnServer(telemetry.ip)) {
      return res.status(403).json({
        success: false,
        error: 'Địa chỉ IP hiện tại đã bị tạm khóa.',
      });
    }

    const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
    const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
    const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
    const bucketName = (process.env.R2_BUCKET_NAME || 'tiemcuonlen-media').trim();
    const publicBaseUrl = (
      process.env.R2_PUBLIC_BASE_URL || 'https://media.tiemcuonlen.shop'
    )
      .trim()
      .replace(/\/+$/, '');

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
      return res.status(503).json({
        success: false,
        error: 'Kho lưu trữ ảnh đám mây R2 chưa được cấu hình đầy đủ trên máy chủ.',
      });
    }

    const rawBody =
      typeof req.body === 'string'
        ? JSON.parse(req.body || '{}')
        : req.body || {};

    const cleanBody = stripUnknownFieldsServer(rawBody, [
      'purpose',
      'dataUri',
      'orderId',
      'productId',
      'conversationId',
      'oauthToken',
      'oauthProvider',
    ]);

    const purpose = sanitizeTextServer(cleanBody.purpose || 'product', 24).toLowerCase();
    if (
      purpose !== 'product' &&
      purpose !== 'voucher_proof' &&
      purpose !== 'chat_image'
    ) {
      return res.status(400).json({
        success: false,
        error: 'Mục đích tải ảnh không hợp lệ.',
      });
    }

    const caller = await verifyAdminOrOAuthCaller(
      req,
      cleanBody.oauthToken,
      cleanBody.oauthProvider
    );

    if (purpose === 'product') {
      if (!caller || !caller.isAdmin) {
        return res.status(403).json({
          success: false,
          error: 'Chỉ Quản trị viên Tiệm Cuộn Len mới có quyền đăng tải ảnh sản phẩm.',
        });
      }
    } else if (purpose === 'voucher_proof') {
      if (!caller) {
        return res.status(401).json({
          success: false,
          error: 'Vui lòng đăng nhập tài khoản để gửi ảnh minh chứng nhận quà nhé!',
        });
      }
    } else if (purpose === 'chat_image' && !caller) {
      const convId = sanitizeTextServer(cleanBody.conversationId || '', 80);
      if (!/^[a-zA-Z0-9_-]{4,80}$/.test(convId)) {
        return res.status(400).json({
          success: false,
          error: 'Phiên trò chuyện không hợp lệ để tải ảnh.',
        });
      }
    }

    const roleTier =
      caller && caller.isAdmin ? 'admin' : caller ? 'user' : 'guest';
    if (!checkUploadRateLimit(telemetry.ip, roleTier)) {
      return res.status(429).json({
        success: false,
        error: 'Bạn đang tải ảnh quá nhanh. Vui lòng đợi ít phút rồi thử lại nhé!',
      });
    }

    const rawDataUri = typeof cleanBody.dataUri === 'string' ? cleanBody.dataUri.trim() : '';
    if (!rawDataUri) {
      return res.status(400).json({
        success: false,
        error: 'Không nhận được dữ liệu ảnh cần tải lên.',
      });
    }

    const commaIdx = rawDataUri.indexOf(',');
    const base64Payload = (commaIdx >= 0 ? rawDataUri.slice(commaIdx + 1) : rawDataUri).replace(
      /\s+/g,
      ''
    );

    const maxBytes =
      purpose === 'product'
        ? MAX_PRODUCT_IMAGE_BYTES
        : purpose === 'chat_image'
          ? MAX_CHAT_IMAGE_BYTES
          : MAX_PROOF_IMAGE_BYTES;
    const estimatedBytes = Math.floor((base64Payload.length * 3) / 4);
    if (estimatedBytes < 16 || estimatedBytes > maxBytes) {
      return res.status(413).json({
        success: false,
        error: `Dung lượng ảnh vượt quá giới hạn cho phép (${(
          maxBytes /
          (1024 * 1024)
        ).toFixed(1)} MB).`,
      });
    }

    const binaryBuffer = Buffer.from(base64Payload, 'base64');
    if (binaryBuffer.length < 16 || binaryBuffer.length > maxBytes) {
      return res.status(413).json({
        success: false,
        error: 'Kích thước ảnh sau giải mã không hợp lệ.',
      });
    }

    const magic = inspectImageMagicBytesServer(binaryBuffer);
    if (!magic.valid || !magic.mime || !magic.ext) {
      await logServerAuditEvent(req, {
        eventType: 'MEDIA_UPLOAD_REJECTED',
        severity: 'CRITICAL',
        userEmail: caller ? caller.email : 'anonymous',
        userId: caller ? caller.id : null,
        details: {
          purpose,
          reason: magic.reason || 'INVALID_MAGIC_BYTES',
        },
      });
      return res.status(400).json({
        success: false,
        error: magic.reason || 'Định dạng tệp ảnh không hợp lệ.',
      });
    }

    const uuid =
      typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : crypto.randomBytes(16).toString('hex');

    const folder =
      purpose === 'product'
        ? 'products'
        : purpose === 'chat_image'
          ? 'chat'
          : 'proofs';
    const objectKey = `${folder}/${uuid}.${magic.ext}`;
    const cacheControl = 'public, max-age=31536000, immutable';

    await putObjectToCloudflareR2({
      accountId,
      accessKeyId,
      secretAccessKey,
      bucketName,
      objectKey,
      bodyBuffer: binaryBuffer,
      contentType: magic.mime,
      cacheControl,
    });

    const publicUrl = `${publicBaseUrl}/${objectKey}`;

    return res.status(200).json({
      success: true,
      url: publicUrl,
      key: objectKey,
      mime: magic.mime,
      bytes: binaryBuffer.length,
    });
  }
);
