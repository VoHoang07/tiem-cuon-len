import { CartProvider, useCart } from '@/store/CartContext';
import { FavoritesProvider, useFavorites } from '@/store/FavoritesContext';
import { ProductProvider, useProducts } from '@/store/ProductContext';
import type { CartItem, Product, Review } from '@/types/product';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';

interface ShopContextType {
  products: Product[];
  productSoldCounts: Record<string, number>;
  shopReviews: Review[];
  pinnedProductIds: string[];
  pinSyncState: 'idle' | 'saving' | 'saved' | 'error';
  cart: CartItem[];
  favorites: string[];
  isLoading: boolean;
  cartHydrated: boolean;
  hasMore: boolean;
  addProduct: (product: Product) => Promise<void>;
  updateProduct: (id: string, product: Product) => Promise<void>;
  removeProduct: (id: string) => void;
  addReview: (productId: string, review: Review) => void;
  removeProductReview: (productId: string, reviewId: string) => void;
  replyToProductReview: (
    productId: string,
    reviewId: string,
    replyText: string
  ) => void;
  refreshProductStats: (forceFresh?: boolean) => Promise<void>;
  addShopReview: (review: Review) => void;
  removeShopReview: (reviewId: string) => void;
  replyToShopReview: (reviewId: string, replyText: string) => void;
  addToCart: (product: Product, quantity: number) => Promise<void>;
  removeFromCart: (productId: string) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  updateCartItemPackaging: (
    productId: string,
    enableGiftBox: boolean,
    giftCardNote?: string
  ) => void;
  clearCart: () => void;
  toggleFavorite: (productId: string) => void;
  isFavorite: (productId: string) => boolean;
  togglePinProduct: (productId: string) => Promise<boolean>;
  movePinnedProduct: (
    productId: string,
    direction: 'up' | 'down'
  ) => Promise<boolean>;
  clearAllPinnedProducts: () => Promise<boolean>;
  cartTotal: number;
  cartCount: number;
  loadMore: () => Promise<void>;
  refetchCartFavorites: () => Promise<void>;
  ensureProductVariantsHydrated: (productId: string) => Promise<void>;
  }

const ShopContext = createContext<ShopContextType | null>(null);

export function ShopProvider({ children }: { children: ReactNode }) {
  return (
    <ProductProvider>
      <CartProvider>
        <FavoritesProvider>
          <ShopBridge>{children}</ShopBridge>
        </FavoritesProvider>
      </CartProvider>
    </ProductProvider>
  );
}

function ShopBridge({ children }: { children: ReactNode }) {
  const {
    products,
    productSoldCounts,
    shopReviews,
    pinnedProductIds,
    pinSyncState,
    isLoading,
    hasMore,
    loadMore,
    addProduct,
    updateProduct,
    removeProduct,
    addReview,
    removeProductReview,
    replyToProductReview,
    refreshProductStats,
    addShopReview,
    removeShopReview,
    replyToShopReview,
    togglePinProduct,
    movePinnedProduct,
    clearAllPinnedProducts,
    refetchProducts,
    ensureProductVariantsHydrated,
  } = useProducts();
  const { cart, cartHydrated, cartTotal, cartCount, addToCart, removeFromCart, updateCartQuantity, updateCartItemPackaging, clearCart, refetchCart } = useCart();
  const { favorites, toggleFavorite, isFavorite } = useFavorites();

  const refetchCartFavorites = useCallback(async () => {
    await Promise.all([refetchCart(), refetchProducts()]);
  }, [refetchCart, refetchProducts]);

  const value = useMemo(
    () => ({
      products,
      productSoldCounts,
      shopReviews,
      pinnedProductIds,
      pinSyncState,
      cart,
      favorites,
      isLoading,
      cartHydrated,
      hasMore,
      addProduct,
      updateProduct,
      removeProduct,
      addReview,
      removeProductReview,
      replyToProductReview,
      refreshProductStats,
      addShopReview,
      removeShopReview,
      replyToShopReview,
      addToCart,
      removeFromCart,
      updateCartQuantity,
      updateCartItemPackaging,
      clearCart,
      toggleFavorite,
      isFavorite,
      togglePinProduct,
      movePinnedProduct,
      clearAllPinnedProducts,
      cartTotal,
      cartCount,
      loadMore,
      refetchCartFavorites,
      ensureProductVariantsHydrated,
    }),
    [
      products,
      productSoldCounts,
      shopReviews,
      pinnedProductIds,
      pinSyncState,
      cart,
      favorites,
      isLoading,
      cartHydrated,
      hasMore,
      addProduct,
      updateProduct,
      removeProduct,
      addReview,
      removeProductReview,
      replyToProductReview,
      refreshProductStats,
      addShopReview,
      removeShopReview,
      replyToShopReview,
      addToCart,
      removeFromCart,
      updateCartQuantity,
      updateCartItemPackaging,
      clearCart,
      toggleFavorite,
      isFavorite,
      togglePinProduct,
      movePinnedProduct,
      clearAllPinnedProducts,
      cartTotal,
      cartCount,
      loadMore,
      refetchCartFavorites,
      ensureProductVariantsHydrated,
    ]
  );

  return (
    <ShopContext.Provider value={value}>
      {children}
    </ShopContext.Provider>
  );
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) {
    throw new Error('useShop must be used within ShopProvider');
  }
  return ctx;
}
