'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { FiHeart, FiShoppingCart, FiCheck } from 'react-icons/fi';
import { useCart } from '@/contexts/CartContext';

export interface ProductVariant {
  id: number;
  name: string;
  price: number;
  originalPrice?: number | null;
  tag?: string | null;
}

export interface ProductAdditionalInfo {
  key: string;
  value: string;
}

interface Product {
  _id: string;
  name: string;
  finalPrice: number;
  originalPrice: number;
  discount?: number;
  rating: number;
  reviews: number;
  images: string[];
  stock?: number;
  sizeVariants?: ProductVariant[];
  potVariants?: ProductVariant[];
  additionalInfo?: ProductAdditionalInfo[];
  showAdditionalInfo?: boolean;
  benefits?: string[];
}

interface ProductGridCardProps {
  product: Product;
}

export default function ProductGridCard({ product }: ProductGridCardProps) {
  const validSizeVariants = Array.isArray(product.sizeVariants) ? product.sizeVariants : [];
  const validPotVariants = Array.isArray(product.potVariants) ? product.potVariants : [];
  const visibleSpecs =
    product.showAdditionalInfo && Array.isArray(product.additionalInfo)
      ? product.additionalInfo.filter((info) => info?.key && info?.value).slice(0, 3)
      : [];

  const [selectedSizeId, setSelectedSizeId] = useState<number | null>(
    validSizeVariants[0]?.id ?? null
  );
  const [selectedPotId, setSelectedPotId] = useState<number | null>(
    validPotVariants[0]?.id ?? null
  );
  const [isWishlisted, setIsWishlisted] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  const { addToCart, clearCart } = useCart();
  const router = useRouter();

  const selectedSize =
    validSizeVariants.find((v) => v.id === selectedSizeId) || validSizeVariants[0] || null;
  const selectedPot =
    validPotVariants.find((v) => v.id === selectedPotId) || validPotVariants[0] || null;

  const plantPrice =
    selectedSize && typeof selectedSize.price === 'number' && selectedSize.price > 0
      ? selectedSize.price
      : Number(product.finalPrice || 0);
  const potPrice = selectedPot && typeof selectedPot.price === 'number' ? selectedPot.price : 0;
  const displayFinalPrice = plantPrice + potPrice;

  const baseOriginalPrice =
    selectedSize?.originalPrice && selectedSize.originalPrice > 0
      ? selectedSize.originalPrice
      : Number(product.originalPrice || 0);
  const displayOriginalPrice = baseOriginalPrice > plantPrice ? baseOriginalPrice + potPrice : 0;

  const discount =
    displayOriginalPrice > displayFinalPrice
      ? Math.round(((displayOriginalPrice - displayFinalPrice) / displayOriginalPrice) * 100)
      : product.discount && product.discount > 0
      ? Math.round(product.discount)
      : 0;

  const isOutOfStock = typeof product.stock === 'number' && product.stock <= 0;
  const mainImage = product.images?.[0] || '';

  const buildCartPayload = () => ({
    productId: product._id,
    name: product.name,
    image: mainImage,
    sizeVariant: {
      id: selectedSize ? String(selectedSize.id) : 'default',
      name: selectedSize?.name || 'Standard',
      price: plantPrice,
    },
    potVariant: {
      id: selectedPot ? String(selectedPot.id) : 'default',
      name: selectedPot?.name || 'No Pot',
      price: potPrice,
    },
    quantity: 1,
    totalPrice: displayFinalPrice,
  });

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addToCart(buildCartPayload(), false);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1600);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    clearCart();
    addToCart(buildCartPayload(), true);
    router.push('/checkout');
  };

  return (
    <div className="flex flex-col h-full rounded-xl border border-gray-200/80 bg-white p-2.5 sm:p-3 transition-shadow hover:shadow-md">
      {/* Image Container */}
      <Link href={`/product/${product._id}`} className="block mb-3">
        <div className="relative overflow-hidden rounded-lg bg-gray-100 aspect-square flex items-center justify-center group">
          {mainImage && (
            <Image
              src={mainImage}
              alt={product.name}
              fill
              sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              onLoad={() => setImageLoaded(true)}
              onError={() => {
                setImageLoaded(true);
                setImageError(true);
              }}
              className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${
                imageLoaded && !imageError ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {imageError && (
            <div className="absolute inset-0 bg-gray-100 flex items-center justify-center">
              <span className="text-gray-400 text-xs">No image</span>
            </div>
          )}

          {!imageLoaded && (
            <div className="absolute inset-0 bg-gradient-to-r from-gray-200 to-gray-300 animate-pulse" />
          )}

          {/* Discount / Stock Badge */}
          {isOutOfStock ? (
            <div className="absolute top-2.5 left-2.5 bg-gray-900/85 text-white px-2.5 py-1 rounded text-xs font-bold font-montserrat">
              Out of Stock
            </div>
          ) : (
            discount > 0 && (
              <div className="absolute top-2.5 left-2.5 bg-green-600 text-white px-2.5 py-1 rounded text-xs font-bold font-montserrat">
                {discount}% OFF
              </div>
            )
          )}

          {/* Wishlist Button */}
          <button
            type="button"
            aria-label="Toggle wishlist"
            onClick={(e) => {
              e.preventDefault();
              setIsWishlisted(!isWishlisted);
            }}
            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 shadow-md flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
          >
            <FiHeart
              size={16}
              className={isWishlisted ? 'fill-red-500 text-red-500' : 'text-gray-600'}
            />
          </button>
        </div>
      </Link>

      {/* Product Info */}
      <div className="flex-1 flex flex-col gap-2">
        {/* Title */}
        <Link href={`/product/${product._id}`}>
          <h3 className="text-sm sm:text-base font-montserrat font-bold text-gray-900 line-clamp-2 hover:text-green-600 transition-colors leading-snug">
            {product.name}
          </h3>
        </Link>

        {/* Rating + Reviews */}
        <div className="flex items-center gap-1 text-xs font-montserrat">
          <div className="flex gap-0.5">
            {[...Array(5)].map((_, i) => (
              <span
                key={i}
                className={`text-xs ${
                  i < Math.floor(product.rating) ? 'text-yellow-400' : 'text-gray-300'
                }`}
              >
                ★
              </span>
            ))}
          </div>
          <span className="text-gray-900 font-medium">{product.rating}</span>
          <span className="text-gray-500">({product.reviews})</span>
        </div>

        {/* Size Variants */}
        {validSizeVariants.length > 0 && (
          <div className="space-y-1">
            <span className="block text-[10px] font-montserrat font-semibold uppercase tracking-wider text-gray-500">
              Size
            </span>
            <div className="flex flex-wrap gap-1.5">
              {validSizeVariants.map((variant) => {
                const isActive = selectedSize?.id === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedSizeId(variant.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] sm:text-xs font-montserrat transition-colors capitalize ${
                      isActive
                        ? 'border-green-600 bg-green-50 text-green-800 font-semibold'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
                    }`}
                  >
                    <span>{variant.name}</span>
                    {typeof variant.price === 'number' && variant.price > 0 && (
                      <span className={isActive ? 'text-green-700' : 'text-gray-500'}>
                        ₹{variant.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Planter / Pot Variants */}
        {validPotVariants.length > 0 && (
          <div className="space-y-1">
            <span className="block text-[10px] font-montserrat font-semibold uppercase tracking-wider text-gray-500">
              Planter
            </span>
            <div className="flex flex-wrap gap-1.5">
              {validPotVariants.map((variant) => {
                const isActive = selectedPot?.id === variant.id;
                return (
                  <button
                    key={variant.id}
                    type="button"
                    onClick={() => setSelectedPotId(variant.id)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] sm:text-xs font-montserrat transition-colors ${
                      isActive
                        ? 'border-green-600 bg-green-50 text-green-800 font-semibold'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
                    }`}
                  >
                    <span>{variant.name}</span>
                    {typeof variant.price === 'number' && variant.price > 0 && (
                      <span className={isActive ? 'text-green-700' : 'text-gray-500'}>
                        +₹{variant.price}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Additional Specs (if enabled on product) */}
        {visibleSpecs.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {visibleSpecs.map((spec, idx) => (
              <span
                key={`${spec.key}-${idx}`}
                className="text-[11px] font-montserrat px-2 py-0.5 rounded bg-gray-50 border border-gray-200 text-gray-700"
              >
                <span className="text-gray-500">{spec.key}:</span> {spec.value}
              </span>
            ))}
          </div>
        )}

        {/* Price */}
        <div className="pt-1">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-base sm:text-lg font-montserrat font-bold text-gray-900">
              ₹{displayFinalPrice.toLocaleString('en-IN')}
            </span>
            {displayOriginalPrice > displayFinalPrice && (
              <span className="text-xs font-montserrat text-gray-400 line-through">
                ₹{displayOriginalPrice.toLocaleString('en-IN')}
              </span>
            )}
          </div>
          {potPrice > 0 && (
            <p className="text-[11px] font-montserrat text-gray-500">
              Plant ₹{plantPrice.toLocaleString('en-IN')} + Planter ₹{potPrice.toLocaleString('en-IN')}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="mt-auto pt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleAddToCart}
            className={`w-full py-2.5 px-2.5 rounded-lg text-xs font-montserrat font-semibold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
              isOutOfStock
                ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                : justAdded
                ? 'bg-green-700 text-white'
                : 'bg-gray-900 hover:bg-black text-white'
            }`}
          >
            {justAdded ? (
              <>
                <FiCheck size={14} />
                <span>Added</span>
              </>
            ) : (
              <>
                <FiShoppingCart size={14} />
                <span>Add to Cart</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={handleBuyNow}
            className={`w-full py-2.5 px-2.5 rounded-lg text-xs font-montserrat font-semibold transition-colors flex items-center justify-center whitespace-nowrap ${
              isOutOfStock
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : 'bg-green-600 hover:bg-green-700 text-white'
            }`}
          >
            {isOutOfStock ? 'Out of Stock' : 'Buy Now'}
          </button>
        </div>
      </div>
    </div>
  );
}
