---
name: expo-web-editorial-boutique-ui
description: >-
  Redesign and align Tiệm Cuộn Len Expo Web storefront UI in Editorial Cozy /
  Seamless Boutique style (unified 1152px/24px rail, full-bleed bands, Playfair
  Display serif, horizontal ticket vouchers, equal-height minimal combo cards,
  persistent Desktop/Mobile BottomNav with footer clearance, local Supabase SDK
  guards, and Desktop/Mobile browser QA).
---

# Expo Web Editorial Cozy / Seamless Boutique UI Playbook

Use this workflow when redesigning, aligning, or verifying storefront pages on **Tiệm Cuộn Len** (Expo Router + React Native Web, **no Tailwind CSS** — styles use `StyleSheet` + `Platform.select({ web: { ... } })`).

## 1. Unified Layout Rail (`max-w-6xl` + `px-6`) & Full-Bleed Bands
- **Single vertical rail across every section:**
  - `MAX_CONTAINER_WIDTH = 1152` (equivalent to `max-w-6xl`).
  - Horizontal gutter: `paddingHorizontal: 24` on Desktop/Tablet (`>= 640px`), `paddingHorizontal: 12` on Mobile (`< 640px`).
  - Apply this exact rail consistently across sticky Header (`src/app/index.tsx`), Hero, USP strip, Voucher section (`GrandOpeningPromoSection.tsx`), `SectionHeader.tsx`, `CategoryChips.tsx`, `ComboShowcaseSection.tsx`, `ProductCard.tsx`, and inner rails of `BoutiqueFooter.tsx`.
- **Full-width edge-to-edge bands inside `FlatList`:**
  - Keep `ListFooter` outer container `width: '100%'` (do **not** constrain `footerOuter` to `MAX_CONTAINER_WIDTH`), so full-bleed bands (Bespoke warm beige band `rgba(243, 236, 226, 0.72)` and Footer `#F5EFE6`) span 100% viewport width while their inner containers stay aligned to `maxWidth: 1152` + `paddingHorizontal: 24/12`.

## 2. Editorial Color Palette, Typography & Sticky Header
- **Palette:** Luminous warm cream canvas `#FAF7F2` with 2–3 ultra-soft diffused radial glows (`opacity: 0.22–0.25`, web `filter: 'blur(64px–72px)'`), clean white cards `#FFFFFF` with subtle border `rgba(44, 30, 22, 0.08)` and soft shadow, espresso ink `#2C1E16` / `#3D2B1F`, muted umber `#6B5344`, wine-terracotta accent `#7C3A30`.
- **Vietnamese Editorial Serif (`Playfair Display` / `Lora`):**
  - Load in `src/app/+html.tsx` **and** inject an idempotent `<link id="tcl-editorial-serif-fonts">` in `src/app/index.tsx` so both `expo start --web` dev mode and static `expo export -p web` render immediately (`fonts.googleapis.com` & `fonts.gstatic.com` are already whitelisted in `vercel.json` CSP).
- **Sticky Header without first-paint overlap:**
  - Render `TopNavBar` outside `FlatList` (`position: 'absolute', top: 0, left: 0, right: 0, zIndex: 30`) with web `backdropFilter: 'blur(14px)'` and scroll-triggered hairline border (`scrollY > 10`).
  - Initialize `headerHeight` to `() => (isDesktop ? 74 : 118)` (never `0`) before `onLayout` refines it, preventing first-paint clipping of the Hero top edge.

## 3. Section Patterns (Keep Logic & Admin/Client Sync Intact)
- **Hero (Asymmetric 60/40):** Borderless directly on `#FAF7F2`; left 60% has eyebrow badge, large Serif headline, concise 2-line subtitle, wine-terracotta CTA (`Khám phá tiệm len →`) beside 2 minimal tags; right 40% is a magazine collage with an arched primary photo (`borderTopLeftRadius / borderTopRightRadius` full arch, soft bottom corners), overlapping single-item secondary photo (prefer `colorOptions[0]?.image` over 4-grid covers), and circular shop medallion seal.
- **USP Strip:** Ultra-slim horizontal bar with top/bottom hairline (`borderTopWidth / borderBottomWidth: 1`, `paddingVertical: 14`), concise 1-line subtitles, synced for both Customer and Admin roles.
- **Voucher Section (`GrandOpeningPromoSection.tsx`):** Single-row Serif header + countdown; horizontal white paper tickets with left accent spine, vertical dashed tear line + top/bottom semi-circle cutouts matching `#FAF7F2`, and compact `Lưu mã` stub.
- **Minimal Boutique Combo Cards (`ComboShowcaseSection.tsx`):**
  - Clean split dual-photo frame (`borderRadius: 16`, `gap: 4`, `#FFFFFF`), minimal `24×24` `+` circle, at most 1 top-right discount pill (`-11k`), no clutter badges on photos.
  - 3-tier body: plain stone eyebrow (no pill/emoji), 2-line quote-free title, 1-line `Gồm: ...` summary.
  - Equal-height rows (`alignItems: 'stretch'`, `flex: 1` body, `marginTop: 'auto'` footer with `borderTopWidth: 1`), single-line price + crossed-out original price, outline pill `Phối mẫu →` with hover inversion on web.
  - Emoji-free theme filter chips with right-edge gradient fade and scroll-next chevron button.
- **Seamless Bottom Bands (`BoutiqueFooter.tsx`):**
  - Bespoke band: full-width warm beige with top/bottom hairlines, inline icon+text commitments (no white pills).
  - Shop Reviews: borderless directly on `#FAF7F2` (`paddingVertical: 48`), minimal empty state without nested boxes, preserving review form and Admin reply/delete actions.
  - Full-width Footer (`#F5EFE6`): subtle muted emerald return note (`rgba(6, 78, 59, 0.05)`, no border), emoji-free straight-aligned link columns, single-row bottom copyright bar.

## 4. Bottom Navigation (`BottomNav.tsx`) — User Preference Guardrail
- **Always keep `BottomNav` visible on BOTH Desktop (floating pill bar at `windowWidth >= 640`) and Mobile (docked bar at `< 640`)** unless the user explicitly asks to remove it and confirms keeping it hidden.
- Always preserve `paddingBottom: BOTTOM_NAV_SPACER` inside `BoutiqueFooter.tsx` (`footerInner`) on both Desktop and Mobile so the floating pill never overlaps the copyright line or `Đầu trang` button.
- Declare 100% of React Hooks before any conditional `return null` in global overlay components (`BottomNav.tsx`, `ShopChatWidget.tsx`).

## 5. Local Dev Supabase Guard (Zero Console Errors Without `.env`)
- `src/services/supabase.ts` falls back to `https://placeholder.supabase.co` when `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` are unset locally.
- Always guard `@supabase/supabase-js` SDK calls (`supabase.from(...)`, `supabase.channel(...)`) with `if (!supabaseUrl || !supabaseAnonKey) return;` across non-critical-path client stores (`ProductContext`, `PaymentMethodsContext`, `ChatContext`, `CartContext`, `AddressContext`, `FavoritesContext`) without modifying Critical Path files (`src/services/supabase.ts`, `api/*`, `OrderContext.tsx`, `vercel.json`).

## 6. Verification Checklist
1. **Desktop (`1440×900`):** Verify `browser_console (error)` = 0, `browser_audit_layout` = 0 overflow/broken images, equal pixel alignment across Header → Hero → USP → Vouchers → Combo cards (identical row heights) → Full-width Footer, and 5 `BottomNav` tabs visible without overlapping footer links.
2. **Mobile (`390×844`):** Call `browser_set_viewport(mobile)` **and reload the page** so React Native Web's `useWindowDimensions` re-measures cleanly; verify `horizontalOverflow === 0`, 5 `BottomNav` tabs, and zero console errors.
3. **Required Project Checks:** Run `npm run security:check` (100% PASS) and `npm run build:web` (23 static routes exported cleanly to `dist/`).
