'use client';

import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { FiFilter, FiChevronDown } from 'react-icons/fi';
import ProductGridCard from './ProductGridCard';
import FilterPanel from './FilterPanel';

interface Product {
  _id: string;
  name: string;
  finalPrice: number;
  originalPrice: number;
  discount?: number;
  rating: number;
  reviews: number;
  images: string[];
  potVariants?: Array<{ id: number; name: string; price: number; originalPrice?: number | null; tag?: string | null }>;
  sizeVariants?: Array<{ id: number; name: string; price: number; originalPrice?: number | null; tag?: string | null }>;
  additionalInfo?: Array<{ key: string; value: string }>;
  showAdditionalInfo?: boolean;
  stock: number;
}

interface ProductGridProps {
  products: Product[];
  categoryName: string;
  onFilterChange?: (filters: { priceRange: [number, number]; rating: number; inStock: boolean }) => void;
}

type SortOption = 'featured' | 'best-selling' | 'name-asc' | 'name-desc' | 'price-low' | 'price-high' | 'newest' | 'rating';
type GridColumns = 2 | 3 | 4;
type MobileGridColumns = 1 | 2;

export default function ProductGrid({
  products,
  categoryName,
  onFilterChange
}: ProductGridProps) {
  const maxProductPrice = useMemo(() => {
    const highest = products.reduce((max, p) => Math.max(max, Number(p.finalPrice) || 0), 0);
    return Math.max(10000, Math.ceil(highest / 500) * 500);
  }, [products]);

  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [gridColumns, setGridColumns] = useState<GridColumns>(3);
  const [mobileColumns, setMobileColumns] = useState<MobileGridColumns>(2);
  const [priceFilterApplied, setPriceFilterApplied] = useState(false);
  const [filters, setFilters] = useState({
    priceRange: [0, 10000] as [number, number],
    rating: 0,
    inStock: false
  });

  const sortedProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      switch (sortBy) {
        case 'price-low':
          return a.finalPrice - b.finalPrice;
        case 'price-high':
          return b.finalPrice - a.finalPrice;
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'rating':
          return b.rating - a.rating;
        case 'newest':
          return String(b._id).localeCompare(String(a._id));
        default:
          return 0;
      }
    });
  }, [products, sortBy]);

  const filteredProducts = useMemo(() => {
    return sortedProducts.filter((product) => {
      const inPriceRange = !priceFilterApplied || (product.finalPrice >= filters.priceRange[0] && product.finalPrice <= filters.priceRange[1]);
      const meetsRating = product.rating >= filters.rating;
      const inStock = !filters.inStock || product.stock > 0;

      return inPriceRange && meetsRating && inStock;
    });
  }, [sortedProducts, filters, priceFilterApplied]);

  const desktopColsClass: Record<GridColumns, string> = {
    2: 'md:grid-cols-2',
    3: 'md:grid-cols-2 lg:grid-cols-3',
    4: 'md:grid-cols-2 lg:grid-cols-4'
  };
  const mobileColsClass = mobileColumns === 1 ? 'grid-cols-1' : 'grid-cols-2';

  return (
    <div className="w-full">
      {/* Filter Panel Modal */}
      <FilterPanel
        isOpen={showFilters}
        onClose={() => setShowFilters(false)}
        maxPrice={maxProductPrice}
        filters={{
          ...filters,
          priceRange: priceFilterApplied ? filters.priceRange : [0, maxProductPrice],
        }}
        onFiltersChange={(newFilters: { priceRange: [number, number]; rating: number; inStock: boolean }) => {
          const isFullRange = newFilters.priceRange[0] <= 0 && newFilters.priceRange[1] >= maxProductPrice;
          setPriceFilterApplied(!isFullRange);
          setFilters(newFilters);
          onFilterChange?.(newFilters);
        }}
      />

      {/* Controls Bar */}
      <div className="flex items-center gap-3 mb-6">
        {/* Filter Button */}
        <button
          onClick={() => setShowFilters(true)}
          className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded text-sm font-montserrat font-normal text-gray-900 hover:bg-gray-50 transition-colors"
        >
          <FiFilter size={16} className="text-gray-900" />
          FILTER
        </button>

        {/* Sort Dropdown */}
        <div className="relative">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="appearance-none px-3 py-2 border border-gray-300 rounded text-sm font-montserrat font-normal bg-white cursor-pointer text-gray-900 hover:bg-gray-50 transition-colors pr-8"
          >
            <option value="featured">Featured</option>
            <option value="best-selling">Best selling</option>
            <option value="name-asc">A-Z</option>
            <option value="name-desc">Z-A</option>
            <option value="price-low">Price: Low to High</option>
            <option value="price-high">Price: High to Low</option>
            <option value="newest">Newest</option>
            <option value="rating">Highest Rated</option>
          </select>
          <FiChevronDown
            size={16}
            className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-gray-900"
          />
        </div>

        {/* Mobile Grid View Toggle (1 | 2 columns) */}
        <div className="ml-auto flex md:hidden items-center gap-1 bg-gray-100 p-1 rounded">
          <button
            type="button"
            onClick={() => setMobileColumns(1)}
            className={`px-2.5 py-1.5 rounded text-sm transition-colors font-montserrat font-normal ${
              mobileColumns === 1
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="1 column"
          >
            1
          </button>
          <button
            type="button"
            onClick={() => setMobileColumns(2)}
            className={`px-2.5 py-1.5 rounded text-sm transition-colors font-montserrat font-normal ${
              mobileColumns === 2
                ? 'bg-white text-gray-900 shadow-xs'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="2 columns"
          >
            2
          </button>
        </div>

        {/* Desktop Grid View Toggle (2 | 3 | 4 columns) */}
        <div className="ml-auto hidden md:flex items-center gap-1 bg-gray-100 p-1 rounded">
          <button
            type="button"
            onClick={() => setGridColumns(2)}
            className={`px-2 py-1.5 rounded text-sm transition-colors font-montserrat font-normal ${
              gridColumns === 2
                ? 'bg-white text-gray-900'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="2 columns"
          >
            2
          </button>
          <button
            type="button"
            onClick={() => setGridColumns(3)}
            className={`px-2 py-1.5 rounded text-sm transition-colors font-montserrat font-normal ${
              gridColumns === 3
                ? 'bg-white text-gray-900'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="3 columns"
          >
            3
          </button>
          <button
            type="button"
            onClick={() => setGridColumns(4)}
            className={`px-2 py-1.5 rounded text-sm transition-colors font-montserrat font-normal ${
              gridColumns === 4
                ? 'bg-white text-gray-900'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            title="4 columns"
          >
            4
          </button>
        </div>
      </div>

      {/* Products Grid */}
      {filteredProducts.length > 0 ? (
        <motion.div
          className={`grid ${mobileColsClass} ${desktopColsClass[gridColumns]} gap-3 sm:gap-5 lg:gap-8`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.22 }}
        >
          {filteredProducts.map((product, index) => (
            <motion.div
              key={product._id}
              className="h-full"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.2,
                delay: Math.min(index, 8) * 0.01,
                ease: 'easeOut'
              }}
            >
              <ProductGridCard product={product} />
            </motion.div>
          ))}
        </motion.div>
      ) : (
        <div className="text-center py-16">
          <p className="text-gray-600 font-montserrat">
            No products found. Try adjusting your filters.
          </p>
        </div>
      )}
    </div>
  );
}
