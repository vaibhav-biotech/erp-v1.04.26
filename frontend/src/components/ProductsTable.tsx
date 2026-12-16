'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { fetchWithStore } from '@/lib/storeConfig';
import { useAuth } from '@/contexts/AuthContext';
import {
  FiEdit2,
  FiTrash2,
  FiChevronUp,
  FiChevronDown,
  FiSearch,
  FiFilter,
  FiLayers,
  FiList,
  FiBox,
  FiCheckCircle,
  FiSlash,
  FiX
} from 'react-icons/fi';

interface Product {
  _id: string;
  sku?: string;
  name: string;
  category: string;
  categoryName?: string;
  subcategory: string;
  originalPrice: number;
  finalPrice: number;
  rating: number;
  reviews: number;
  stock: number;
  images: string[];
  status: 'active' | 'inactive' | 'draft';
  createdAt: string;
  updatedAt?: string;
}


interface ProductsTableProps {
  onEdit?: (product: Product) => void;
  onDelete?: (productId: string) => void;
  onRefresh?: () => void;
  categoryId?: string | null;
  categoryName?: string | null;
  headerActions?: React.ReactNode;
}

type SortField = 'name' | 'category' | 'finalPrice' | 'rating' | 'createdAt';
type SortOrder = 'asc' | 'desc';

const getProductsTableCacheKey = (categoryId?: string | null) =>
  `store_admin_products_table_state_v3_${categoryId || 'all'}`;
const PRODUCTS_TABLE_CACHE_TTL_MS = 30 * 60 * 1000;

interface ProductsTableCacheState {
  timestamp: number;
  products: Product[];
  searchQuery: string;
  filterStatus: 'all' | 'active' | 'inactive' | 'draft';
  filterStockStatus: 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';
  groupByCategory: boolean;
  sortField: SortField;
  sortOrder: SortOrder;
  pagination: {
    currentPage: number;
    pageSize: number;
    totalPages: number;
    total: number;
  };
  topPicksProductIds: string[];
  topPicksConfig: {
    title: string;
    subheading: string;
    productCount: number;
  };
}

const normalizeProductId = (value: unknown): string => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value !== null) {
    const asAny = value as Record<string, unknown>;
    if (typeof asAny.$oid === 'string') return asAny.$oid;
    if (typeof asAny._id === 'string') return asAny._id;
    if (typeof asAny.toString === 'function') {
      const parsed = asAny.toString();
      if (parsed && parsed !== '[object Object]') return parsed;
    }
  }
  return '';
};

const normalizeProductIdList = (ids: unknown[]): string[] =>
  Array.from(
    new Set(
      ids
        .map((id) => normalizeProductId(id))
        .filter(Boolean)
    )
  );

export const ProductsTable: React.FC<ProductsTableProps> = ({
  onEdit,
  onDelete,
  onRefresh,
  categoryId,
  categoryName,
  headerActions,
}) => {
  const { admin } = useAuth();
  const basePath = admin?.role === 'inventory_admin' 
    ? '/inventory' 
    : '/admin/dashboard/store-admin';
    
  const cacheKey = getProductsTableCacheKey(categoryId);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive' | 'draft'>('all');
  const [filterStockStatus, setFilterStockStatus] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock'>('all');
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [pagination, setPagination] = useState({
    currentPage: 1,
    pageSize: 10,
    totalPages: 1,
    total: 0
  });
  const [topPicksProductIds, setTopPicksProductIds] = useState<string[]>([]);
  const [topPicksConfig, setTopPicksConfig] = useState({
    title: 'Top Picks',
    subheading: 'Curated products selected by our store team',
    productCount: 4,
  });
  const [updatingTopPickId, setUpdatingTopPickId] = useState<string | null>(null);
  const [updatingStatusIds, setUpdatingStatusIds] = useState<Record<string, boolean>>({});
  const [isBulkUpdatingStatus, setIsBulkUpdatingStatus] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [initialized, setInitialized] = useState(false);
  const [skipInitialFetch, setSkipInitialFetch] = useState(false);

  const showBanner = (type: 'success' | 'error', text: string) => {
    setStatusBanner({ type, text });
  };

  useEffect(() => {
    if (!statusBanner) return;
    const timer = setTimeout(() => setStatusBanner(null), 4500);
    return () => clearTimeout(timer);
  }, [statusBanner]);

  const clearSelection = () => {
    setSelectedProductIds([]);
    setSelectAllMatching(false);
  };

  const clearTableCache = () => {
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem(cacheKey);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') {
      setInitialized(true);
      return;
    }

    try {
      const raw = sessionStorage.getItem(cacheKey);
      if (!raw) {
        setInitialized(true);
        return;
      }

      const parsed: ProductsTableCacheState = JSON.parse(raw);
      if (!parsed?.timestamp || Date.now() - parsed.timestamp > PRODUCTS_TABLE_CACHE_TTL_MS) {
        sessionStorage.removeItem(cacheKey);
        setInitialized(true);
        return;
      }

      setProducts(Array.isArray(parsed.products) ? parsed.products : []);
      setSearchQuery(parsed.searchQuery || '');
      setFilterStatus(parsed.filterStatus || 'all');
      setFilterStockStatus(parsed.filterStockStatus || 'all');
      setGroupByCategory(parsed.groupByCategory || false);
      setSortField(parsed.sortField || 'createdAt');
      setSortOrder(parsed.sortOrder || 'desc');
      setPagination(parsed.pagination || {
        currentPage: 1,
        pageSize: 10,
        totalPages: 1,
        total: 0,
      });
      setTopPicksProductIds(Array.isArray(parsed.topPicksProductIds) ? normalizeProductIdList(parsed.topPicksProductIds) : []);
      setTopPicksConfig(parsed.topPicksConfig || {
        title: 'Top Picks',
        subheading: 'Curated products selected by our store team',
        productCount: 4,
      });
      setSkipInitialFetch(true);
    } catch {
      sessionStorage.removeItem(cacheKey);
    } finally {
      setInitialized(true);
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetch) {
      setSkipInitialFetch(false);
      return;
    }

    clearSelection();
    fetchProducts();
  }, [skipInitialFetch, pagination.currentPage, pagination.pageSize, filterStatus, filterStockStatus, categoryId, categoryName, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(localSearchQuery);
      setPagination(prev => ({ ...prev, currentPage: 1 }));
    }, 400);
    return () => clearTimeout(timer);
  }, [localSearchQuery]);

  useEffect(() => {
    fetchTopPicksConfig();
  }, []);



  const fetchProducts = async () => {
    setIsLoading(true);
    try {
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;
      let url = `/api/products?limit=${pagination.pageSize}&skip=${(pagination.currentPage - 1) * pagination.pageSize}`;

      if (filterStatus !== 'all') {
        url += `&status=${filterStatus}`;
      }
      
      if (filterStockStatus !== 'all') {
        url += `&stockStatus=${filterStockStatus}`;
      }

      if (categoryId && categoryId !== 'null' && categoryId !== 'undefined') {
        url += `&category=${categoryId}`;
      }
      
      let normalizedCategoryName = (categoryName || '').trim();
      if (normalizedCategoryName === 'null' || normalizedCategoryName === 'undefined') {
        normalizedCategoryName = '';
      }

      if (normalizedCategoryName) {
        url += `&categoryName=${encodeURIComponent(normalizedCategoryName)}`;
      }

      if (searchQuery && searchQuery.trim()) {
        url += `&search=${encodeURIComponent(searchQuery.trim())}`;
      }

      const response = await fetchWithStore(url, { token: adminToken });
      if (!response.ok) throw new Error('Failed to fetch products');

      const data = await response.json();
      const total = Number(data?.pagination?.total || 0);
      const totalPages = Math.max(1, Math.ceil(total / pagination.pageSize));

      // If cached/current page is now out of range (e.g. product count reduced),
      // move back to page 1 and let the effect refetch with valid skip.
      if (pagination.currentPage > totalPages) {
        setPagination((prev) => ({
          ...prev,
          currentPage: 1,
          total,
          totalPages,
        }));
        setProducts([]);
        return;
      }

      const rawProducts = Array.isArray(data?.data) ? data.data : [];

      setProducts(rawProducts);
      setPagination(prev => ({
        ...prev,
        total,
        totalPages
      }));
    } catch (error) {
      console.error('Error fetching products:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTopPicksConfig = async () => {
    try {
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;
      const response = await fetchWithStore('/api/landing/top-picks/admin', { token: adminToken });
      if (!response.ok) throw new Error('Failed to fetch top picks config');

      const data = await response.json();
      const config = data?.data?.config || {};

      setTopPicksConfig({
        title: config.title || 'Top Picks',
        subheading: config.subheading || 'Curated products selected by our store team',
        productCount: Number(config.productCount || 4),
      });
      setTopPicksProductIds(Array.isArray(config.productIds) ? normalizeProductIdList(config.productIds) : []);
    } catch (error) {
      console.error('Error loading top picks config:', error);
    }
  };

  const toggleTopPick = async (productId: string) => {
    const product = products.find((item) => item._id === productId);
    if (!product || product.status !== 'active') {
      alert('Only active products can be marked as Top Pick');
      return;
    }

    const normalizedCurrentIds = normalizeProductIdList(topPicksProductIds);
    const normalizedProductId = normalizeProductId(productId);

    const nextIds = normalizedCurrentIds.includes(normalizedProductId)
      ? normalizedCurrentIds.filter((id) => id !== normalizedProductId)
      : [...normalizedCurrentIds, normalizedProductId];

    try {
      setUpdatingTopPickId(productId);
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;

      const response = await fetchWithStore('/api/landing/top-picks/admin', {
        method: 'PUT',
        token: adminToken,
        body: JSON.stringify({
          title: topPicksConfig.title,
          subheading: topPicksConfig.subheading,
          productCount: topPicksConfig.productCount,
          productIds: nextIds,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to update top picks');
      }

      setTopPicksProductIds(nextIds);
      // Refetch config to confirm save worked
      await fetchTopPicksConfig();
    } catch (error) {
      console.error('Error updating top picks:', error);
      alert('Failed to update top picks marker');
    } finally {
      setUpdatingTopPickId(null);
    }
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const handleDelete = async (productId: string) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;

    try {
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;
      const response = await fetchWithStore(`/api/products/${productId}`, {
        method: 'DELETE'
        , token: adminToken
      });

      if (!response.ok) throw new Error('Delete failed');

      setProducts(products.filter(p => p._id !== productId));
      if (onDelete) onDelete(productId);
    } catch (error) {
      console.error('Error deleting product:', error);
      alert('Failed to delete product');
    }
  };

  const handleToggleProductStatus = async (product: Product) => {
    if (updatingStatusIds[product._id] || isBulkUpdatingStatus) return;

    const previousStatus = product.status;
    const nextStatus: 'active' | 'inactive' = product.status === 'active' ? 'inactive' : 'active';

    setUpdatingStatusIds((prev) => ({ ...prev, [product._id]: true }));
    setProducts((prev) =>
      prev.map((item) =>
        item._id === product._id ? { ...item, status: nextStatus } : item
      )
    );

    try {
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;
      const response = await fetchWithStore(`/api/products/${product._id}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: JSON.stringify({ status: nextStatus }),
      });

      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload?.error || payload?.message || 'Failed to update product status');
      }

      clearTableCache();

      if (filterStatus !== 'all' && filterStatus !== nextStatus) {
        setProducts((prev) => prev.filter((item) => item._id !== product._id));
        setSelectedProductIds((prev) => prev.filter((id) => id !== product._id));
        setPagination((prev) => {
          const nextTotal = Math.max(0, prev.total - 1);
          return {
            ...prev,
            total: nextTotal,
            totalPages: Math.max(1, Math.ceil(nextTotal / prev.pageSize)),
          };
        });
      }

      showBanner(
        'success',
        `"${product.name}" marked as ${nextStatus === 'active' ? 'Active' : 'Inactive'}.`
      );
      if (onRefresh) onRefresh();
    } catch (error) {
      setProducts((prev) =>
        prev.map((item) =>
          item._id === product._id ? { ...item, status: previousStatus } : item
        )
      );
      showBanner(
        'error',
        error instanceof Error ? error.message : 'Failed to update product status'
      );
    } finally {
      setUpdatingStatusIds((prev) => {
        const next = { ...prev };
        delete next[product._id];
        return next;
      });
    }
  };

  const handleBulkStatusUpdate = async (targetStatus: 'active' | 'inactive') => {
    if (isBulkUpdatingStatus) return;
    if (!selectAllMatching && selectedProductIds.length === 0) return;

    setIsBulkUpdatingStatus(true);
    try {
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;

      const normalizedCategoryName =
        categoryName && categoryName !== 'null' && categoryName !== 'undefined'
          ? categoryName.trim()
          : '';
      const normalizedCategoryId =
        categoryId && categoryId !== 'null' && categoryId !== 'undefined'
          ? categoryId
          : '';

      const requestBody = selectAllMatching
        ? {
            applyToAll: true,
            status: targetStatus,
            filters: {
              category: normalizedCategoryId || undefined,
              categoryName: normalizedCategoryName || undefined,
              status: filterStatus !== 'all' ? filterStatus : undefined,
              stockStatus: filterStockStatus !== 'all' ? filterStockStatus : undefined,
              search: searchQuery.trim() || undefined,
            },
          }
        : {
            applyToAll: false,
            productIds: selectedProductIds,
            status: targetStatus,
          };

      const response = await fetchWithStore('/api/products/bulk-status', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify(requestBody),
      });

      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload?.error || payload?.message || 'Bulk status update failed');
      }

      clearTableCache();
      clearSelection();

      const updatedCount = Number(payload.matchedCount ?? (selectAllMatching ? pagination.total : selectedProductIds.length));
      showBanner(
        'success',
        `Marked ${updatedCount} product${updatedCount === 1 ? '' : 's'} as ${targetStatus === 'active' ? 'Active' : 'Inactive'}.`
      );

      await fetchProducts();
      if (onRefresh) onRefresh();
    } catch (error) {
      showBanner(
        'error',
        error instanceof Error ? error.message : 'Failed to bulk update product status'
      );
    } finally {
      setIsBulkUpdatingStatus(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectAllMatching || selectedProductIds.length === 0) return;
    if (!window.confirm(`WARNING: Are you sure you want to permanently delete these ${selectedProductIds.length} products? This cannot be undone.`)) return;

    try {
      const adminToken = typeof window !== 'undefined' ? localStorage.getItem('adminToken') || undefined : undefined;
      const response = await fetchWithStore('/api/products/bulk-delete', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ productIds: selectedProductIds })
      });

      if (!response.ok) throw new Error('Bulk delete failed');

      clearTableCache();
      setProducts(products.filter(p => !selectedProductIds.includes(p._id)));
      clearSelection();
      showBanner('success', 'Selected products deleted.');
      if (onRefresh) onRefresh();
    } catch (error) {
      console.error('Error bulk deleting products:', error);
      showBanner('error', 'Failed to bulk delete products');
    }
  };

  const sortedProducts = [...products]
    .sort((a, b) => {
      let aValue: any = a[sortField];
      let bValue: any = b[sortField];

      // Handle dates
      if (sortField === 'createdAt') {
        aValue = new Date(aValue).getTime();
        bValue = new Date(bValue).getTime();
      }

      if (aValue < bValue) return sortOrder === 'asc' ? -1 : 1;
      if (aValue > bValue) return sortOrder === 'asc' ? 1 : -1;
      return 0;
    });

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortOrder === 'asc' ? <FiChevronUp size={16} /> : <FiChevronDown size={16} />;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'inactive':
        return 'bg-red-100 text-red-800';
      case 'draft':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const renderProductRow = (product: Product) => {
    const isRowSelected = selectAllMatching || selectedProductIds.includes(product._id);
    const isActive = product.status === 'active';
    const isRowUpdating = Boolean(updatingStatusIds[product._id]);

    return (
    <tr key={product._id} className={`border-b border-gray-200 transition ${isRowSelected ? 'bg-green-50' : 'hover:bg-gray-50'}`}>
      <td className="px-6 py-4">
        <input
          type="checkbox"
          className="rounded border-gray-300 text-green-600 focus:ring-green-500 cursor-pointer w-4 h-4"
          checked={isRowSelected}
          onChange={(e) => {
            if (selectAllMatching) {
              setSelectAllMatching(false);
              setSelectedProductIds(
                e.target.checked
                  ? sortedProducts.map((p) => p._id)
                  : sortedProducts.map((p) => p._id).filter((id) => id !== product._id)
              );
              return;
            }
            setSelectedProductIds(prev =>
              e.target.checked
                ? [...prev, product._id]
                : prev.filter(id => id !== product._id)
            );
          }}
        />
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          {product.images && product.images[0] && (
            <img
              src={product.images[0]}
              alt={product.name}
              className="w-10 h-10 object-cover rounded"
            />
          )}
          <div className="flex flex-col">
            <span className="font-medium text-gray-900 truncate max-w-[200px]" title={product.name}>{product.name}</span>
          </div>
        </div>
      </td>
      <td className="px-6 py-4 text-sm font-mono text-gray-600">
        {product.sku || '-'}
      </td>
      <td className="px-6 py-4 text-sm text-gray-600">
        {product.categoryName || product.category}
      </td>
      <td className="px-6 py-4 text-sm font-semibold text-gray-900">
        ₹{product.finalPrice.toLocaleString()}
      </td>
      <td className="px-6 py-4 text-sm text-gray-600">
        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${product.stock > 10 ? 'bg-green-100 text-green-800' : product.stock > 0 ? 'bg-yellow-100 text-yellow-800' : 'bg-red-100 text-red-800'}`}>
          {product.stock} units
        </span>
      </td>
      <td className="px-6 py-4 text-sm">
        <span className="text-yellow-600">⭐ {product.rating}</span>
        <span className="text-gray-600 ml-1">({product.reviews})</span>
      </td>
      <td className="px-6 py-4">
        <button
          type="button"
          role="switch"
          aria-checked={isActive}
          aria-label={`Set ${product.name} ${isActive ? 'inactive' : 'active'}`}
          disabled={isRowUpdating || isBulkUpdatingStatus}
          onClick={() => handleToggleProductStatus(product)}
          title={isActive ? 'Click to mark Inactive' : 'Click to mark Active'}
          className="inline-flex items-center gap-2.5 group focus:outline-none disabled:opacity-60 cursor-pointer"
        >
          <span
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ${
              isActive ? 'bg-green-600' : 'bg-gray-300'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform duration-200 ${
                isActive ? 'translate-x-[18px]' : 'translate-x-1'
              }`}
            />
          </span>
          <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${getStatusColor(product.status)}`}>
            {isRowUpdating ? 'Saving...' : product.status}
          </span>
        </button>
      </td>
      <td className="px-6 py-4">
        <button
          onClick={() => toggleTopPick(product._id)}
          disabled={updatingTopPickId === product._id || product.status !== 'active'}
          className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
            topPicksProductIds.includes(product._id)
              ? 'bg-purple-100 text-purple-800 border-purple-300'
              : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
          } disabled:opacity-60`}
          title="Toggle top pick"
        >
          {updatingTopPickId === product._id
            ? 'Saving...'
            : product.status !== 'active'
              ? 'Inactive'
              : topPicksProductIds.includes(product._id)
                ? 'Top Picked'
                : 'Mark'}
        </button>
      </td>
      <td className="px-6 py-4 text-sm text-gray-600">
        {new Date(product.updatedAt || product.createdAt || Date.now()).toLocaleDateString()}
      </td>
      <td className="px-6 py-4">
        <div className="flex gap-2">
              <Link
                href={`${basePath}/products/${product._id}`}
                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                title="View & Edit"
              >
                <FiEdit2 size={18} />
              </Link>
              <button
                onClick={() => handleDelete(product._id)}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                title="Delete"
              >
                <FiTrash2 size={18} />
              </button>
        </div>
      </td>
    </tr>
    );
  };

  const selectedCount = selectAllMatching ? pagination.total : selectedProductIds.length;
  const allOnPageSelected = sortedProducts.length > 0 && (selectAllMatching || selectedProductIds.length === sortedProducts.length);

  return (
    <div className="bg-white rounded-lg shadow-lg">
      {/* Header with Search & Filter */}
      <div className="p-6 border-b border-gray-200 rounded-t-lg">
        {statusBanner && (
          <div
            className={`mb-4 px-4 py-3 rounded-lg border text-sm font-medium flex items-center justify-between ${
              statusBanner.type === 'success'
                ? 'bg-green-50 border-green-200 text-green-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="ml-3 opacity-70 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <FiX size={16} />
            </button>
          </div>
        )}

        {selectedCount > 0 && (
          <div className="mb-4 p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-lg flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="text-emerald-950 font-semibold">
                {selectAllMatching
                  ? `All ${pagination.total} matching products selected`
                  : `${selectedProductIds.length} of ${pagination.total} product${pagination.total === 1 ? '' : 's'} selected`}
              </span>

              {!selectAllMatching && pagination.total > sortedProducts.length && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProductIds(sortedProducts.map((p) => p._id));
                    setSelectAllMatching(true);
                  }}
                  className="text-emerald-700 hover:text-emerald-900 font-semibold underline underline-offset-2"
                >
                  Select all {pagination.total} products
                </button>
              )}

              {selectAllMatching && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectAllMatching(false);
                    setSelectedProductIds(sortedProducts.map((p) => p._id));
                  }}
                  className="text-emerald-700 hover:text-emerald-900 font-medium underline underline-offset-2"
                >
                  Select only {sortedProducts.length} on this page
                </button>
              )}

              <button
                type="button"
                onClick={clearSelection}
                className="text-gray-600 hover:text-gray-900 text-xs font-medium underline underline-offset-2"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBulkUpdatingStatus}
                onClick={() => handleBulkStatusUpdate('active')}
                className="px-3.5 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition text-sm font-medium flex items-center gap-1.5 disabled:opacity-60"
              >
                <FiCheckCircle size={15} />
                {isBulkUpdatingStatus ? 'Updating...' : 'Mark Active'}
              </button>
              <button
                type="button"
                disabled={isBulkUpdatingStatus}
                onClick={() => handleBulkStatusUpdate('inactive')}
                className="px-3.5 py-2 bg-gray-800 text-white rounded-lg hover:bg-gray-900 transition text-sm font-medium flex items-center gap-1.5 disabled:opacity-60"
              >
                <FiSlash size={15} />
                {isBulkUpdatingStatus ? 'Updating...' : 'Mark Inactive'}
              </button>
              <button
                type="button"
                disabled={selectAllMatching || isBulkUpdatingStatus}
                onClick={handleBulkDelete}
                title={
                  selectAllMatching
                    ? 'Bulk delete is limited to page-selected rows for safety'
                    : 'Delete selected products'
                }
                className="px-3.5 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm font-medium flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FiTrash2 size={15} /> Delete Selected
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          {/* Search */}
          <div className="flex-1 w-full relative">
            <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search by product name or SKU..."
              value={localSearchQuery}
              onChange={(e) => setLocalSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:border-green-500 focus:ring-1 focus:ring-green-500"
            />
          </div>

          {/* Filters */}
          <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
            <div className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1">
              <FiFilter size={16} className="text-gray-500" />
              
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as any);
                  setPagination(prev => ({ ...prev, currentPage: 1 }));
                }}
                className="bg-transparent border-none text-sm focus:ring-0 py-1 cursor-pointer text-gray-700"
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="draft">Draft</option>
              </select>

              <div className="w-px h-5 bg-gray-300 mx-1"></div>
              
              <select
                value={filterStockStatus}
                onChange={(e) => {
                  setFilterStockStatus(e.target.value as any);
                  setPagination(prev => ({ ...prev, currentPage: 1 }));
                }}
                className="bg-transparent border-none text-sm focus:ring-0 py-1 cursor-pointer text-gray-700"
              >
                <option value="all">All Stock</option>
                <option value="in_stock">In Stock</option>
                <option value="low_stock">Low Stock</option>
                <option value="out_of_stock">Out of Stock</option>
              </select>

              <div className="w-px h-5 bg-gray-300 mx-1"></div>

              <select
                aria-label="Products per page"
                value={pagination.pageSize}
                onChange={(e) => {
                  setPagination(prev => ({ ...prev, pageSize: Number(e.target.value), currentPage: 1 }));
                }}
                className="bg-transparent border-none text-sm focus:ring-0 py-1 cursor-pointer text-gray-700"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
                <option value={200}>200 / page</option>
              </select>
            </div>

            <button
              onClick={() => setGroupByCategory(!groupByCategory)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-medium transition ${
                groupByCategory 
                  ? 'bg-blue-50 border-blue-200 text-blue-700' 
                  : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {groupByCategory ? <FiLayers size={16} /> : <FiList size={16} />}
              <span className="hidden sm:inline">{groupByCategory ? 'Grouped' : 'Group By Category'}</span>
            </button>

            {headerActions && (
              <div className="flex items-center gap-3 border-l border-gray-200 pl-3 ml-1">
                {headerActions}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1200px] whitespace-nowrap">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="px-6 py-3 text-left">
                <input
                  type="checkbox"
                  aria-label="Select all products on this page"
                  className="rounded border-gray-300 text-green-600 focus:ring-green-500 cursor-pointer w-4 h-4"
                  checked={allOnPageSelected}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedProductIds(sortedProducts.map(p => p._id));
                    } else {
                      clearSelection();
                    }
                  }}
                />
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                <button
                  onClick={() => handleSort('name')}
                  className="flex items-center gap-2 hover:text-green-600 transition"
                >
                  Product Name {getSortIcon('name')}
                </button>
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Product ID (SKU)
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Category
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                <button
                  onClick={() => handleSort('finalPrice')}
                  className="flex items-center gap-2 hover:text-green-600 transition"
                >
                  Price {getSortIcon('finalPrice')}
                </button>
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Stock
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                <button
                  onClick={() => handleSort('rating')}
                  className="flex items-center gap-2 hover:text-green-600 transition"
                >
                  Rating {getSortIcon('rating')}
                </button>
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Status
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Top Pick
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Date of Update
              </th>
              <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={11} className="px-6 py-12 text-center">
                  <div className="flex justify-center items-center gap-3 text-gray-500">
                    <div className="w-5 h-5 border-2 border-green-500 border-t-transparent rounded-full animate-spin"></div>
                    Loading products...
                  </div>
                </td>
              </tr>
            ) : sortedProducts.length === 0 ? (
              <tr>
                <td colSpan={11} className="px-6 py-12 text-center text-gray-500 bg-gray-50">
                  <FiBox size={32} className="mx-auto mb-3 text-gray-400" />
                  <p className="text-base font-medium">No products found</p>
                  <p className="text-sm mt-1">Try adjusting your search or filters.</p>
                </td>
              </tr>
            ) : groupByCategory ? (
              Object.entries(
                sortedProducts.reduce((acc, product) => {
                  const cat = product.categoryName || product.category || 'Uncategorized';
                  if (!acc[cat]) acc[cat] = [];
                  acc[cat].push(product);
                  return acc;
                }, {} as Record<string, Product[]>)
              ).map(([category, catProducts]) => (
                <React.Fragment key={category}>
                  <tr className="bg-gray-100 border-b border-gray-200">
                    <td colSpan={11} className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        <FiLayers className="text-gray-500" />
                        <span className="font-semibold text-gray-800 text-sm">{category}</span>
                        <span className="bg-white px-2 py-0.5 rounded-full text-xs text-gray-500 border border-gray-200">
                          {catProducts.length} items
                        </span>
                      </div>
                    </td>
                  </tr>
                  {catProducts.map(product => renderProductRow(product))}
                </React.Fragment>
              ))
            ) : (
              sortedProducts.map((product) => renderProductRow(product))
            )}
          </tbody>
        </table>
      </div>

      {/* Sticky Pagination & Page Size Footer */}
      <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur-sm pl-6 pr-20 py-3.5 border-t border-gray-200 rounded-b-lg shadow-[0_-4px_12px_rgba(0,0,0,0.06)] flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-gray-600">
            Showing page {pagination.currentPage} of {Math.max(1, pagination.totalPages)} ({pagination.total} total)
          </p>
          <div className="flex items-center gap-2 border-l border-gray-300 pl-3">
            <span className="text-sm text-gray-600">Rows per page:</span>
            <select
              aria-label="Rows per page"
              value={pagination.pageSize}
              onChange={(e) => setPagination(prev => ({ ...prev, pageSize: Number(e.target.value), currentPage: 1 }))}
              className="bg-white border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm font-medium text-gray-800 cursor-pointer focus:outline-none focus:border-green-500"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
          </div>
        </div>

        {pagination.totalPages > 1 && (
          <div className="flex gap-2">
            <button
              onClick={() => setPagination(prev => ({ ...prev, currentPage: Math.max(1, prev.currentPage - 1) }))}
              disabled={pagination.currentPage === 1}
              className="px-3.5 py-1.5 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition"
            >
              Previous
            </button>
            <button
              onClick={() => setPagination(prev => ({ ...prev, currentPage: Math.min(prev.totalPages, prev.currentPage + 1) }))}
              disabled={pagination.currentPage === pagination.totalPages}
              className="px-3.5 py-1.5 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 transition"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProductsTable;
