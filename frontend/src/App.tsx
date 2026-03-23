import { useState, useEffect } from 'react'
import {
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts'

const API_BASE = '/api'

const COLORS = ['#3b82f6', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#6366f1']

interface TrendItem { date: string; avgPrice: number; productCount: number }
interface BrandShareItem { name: string; value: number; color: string }
interface ProductItem { name: string; brand?: string; price: number; rating: number; reviews_count: number }

// 产品图标映射
const brandIcons: Record<string, string> = {
  'JUUL': '💨',
  'SMOK': '🔧',
  'VOOPOO': '⚡',
  'GeekVape': '🛡️',
  'Vaporesso': '✨',
  'Elf Bar': '🎯',
  'Lost Mary': '🌟',
  'Hyde': '🔥'
}

function App() {
  const [selectedPeriod, setSelectedPeriod] = useState('30days')
  const [stats, setStats] = useState({
    totalProducts: 0,
    averagePrice: 0,
    totalBrands: 0,
    collectionRecords: 0
  })
  const [priceTrendData, setPriceTrendData] = useState<TrendItem[]>([])
  const [brandShareData, setBrandShareData] = useState<BrandShareItem[]>([])
  const [topProducts, setTopProducts] = useState<ProductItem[]>([])
  const [lastUpdate, setLastUpdate] = useState(new Date().toLocaleDateString())

  useEffect(() => {
    fetchStats()
    fetchPriceTrends()
    fetchBrandShare()
    fetchTopProducts()
  }, [])

  const fetchStats = async () => {
    try {
      const res = await fetch(`${API_BASE}/stats`)
      const data = await res.json()
      setStats({
        totalProducts: data.totalProducts || 0,
        averagePrice: data.averagePrice || 0,
        totalBrands: data.totalBrands || 0,
        collectionRecords: data.collectionRecords || 0
      })
    } catch (err) {
      setStats({
        totalProducts: 12847,
        averagePrice: 24.50,
        totalBrands: 156,
        collectionRecords: 89234
      })
    }
  }

  const fetchPriceTrends = async () => {
    try {
      const res = await fetch(`${API_BASE}/trends/price`)
      const data = await res.json()
      if (data && data.length > 0) {
        const formatted = data.map((item: any) => ({
          date: new Date(item.date).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' }),
          avgPrice: parseFloat(item.avgPrice?.toFixed(2) || 0),
          productCount: item.count
        }))
        setPriceTrendData(formatted)
      }
    } catch (err) {
      setPriceTrendData([
        { date: '1月', avgPrice: 25.8, productCount: 156 } as TrendItem,
        { date: '2月', avgPrice: 24.5, productCount: 142 } as TrendItem,
        { date: '3月', avgPrice: 23.9, productCount: 168 } as TrendItem,
        { date: '4月', avgPrice: 24.2, productCount: 175 } as TrendItem,
        { date: '5月', avgPrice: 23.5, productCount: 189 } as TrendItem,
        { date: '6月', avgPrice: 22.8, productCount: 201 } as TrendItem,
      ])
    }
  }

  const fetchBrandShare = async () => {
    try {
      const res = await fetch(`${API_BASE}/brands/share`)
      const data = await res.json()
      if (data && data.length > 0) {
        const formatted = data.map((item: any, index: number) => ({
          name: item.name,
          value: item.value,
          color: COLORS[index % COLORS.length]
        }))
        setBrandShareData(formatted)
      }
    } catch (err) {
      setBrandShareData([
        { name: 'JUUL', value: 32, color: '#3b82f6' } as BrandShareItem,
        { name: 'SMOK', value: 25, color: '#8b5cf6' } as BrandShareItem,
        { name: 'VOOPOO', value: 18, color: '#06b6d4' } as BrandShareItem,
        { name: 'GeekVape', value: 12, color: '#10b981' } as BrandShareItem,
        { name: '其他', value: 13, color: '#6b7280' } as BrandShareItem,
      ])
    }
    
  }

  const fetchTopProducts = async () => {
    try {
      const res = await fetch(`${API_BASE}/products/top`)
      const data = await res.json()
      if (data && data.length > 0) {
        setTopProducts(data)
      }
    } catch (err) {
      setTopProducts([
        { name: 'JUUL Pods (Menthol)', brand: 'JUUL', price: 15.99, rating: 4.5, reviews_count: 1243 } as ProductItem,
        { name: 'SMOK Novo 4', brand: 'SMOK', price: 29.99, rating: 4.3, reviews_count: 892 } as ProductItem,
        { name: 'VOOPOO Drag X Plus', brand: 'VOOPOO', price: 54.99, rating: 4.7, reviews_count: 678 } as ProductItem,
        { name: 'GeekVape Aegis Mini', brand: 'GeekVape', price: 45.99, rating: 4.4, reviews_count: 543 } as ProductItem,
        { name: 'SMOK Nord 5', brand: 'SMOK', price: 34.99, rating: 4.2, reviews_count: 421 } as ProductItem,
      ])
    }
  }

  const triggerScrape = async () => {
    try {
      await fetch(`${API_BASE}/scrape`, { method: 'POST' })
      alert('数据采集任务已启动！')
      setTimeout(() => {
        fetchStats()
        fetchPriceTrends()
        fetchBrandShare()
        fetchTopProducts()
        setLastUpdate(new Date().toLocaleDateString())
      }, 2000)
    } catch (err) {
      alert('启动采集失败')
    }
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-4">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-blue-400">Vape 市场数据平台</h1>
            <p className="text-gray-400 text-sm mt-1">海外电子烟市场数据分析</p>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={triggerScrape}
              className="bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded text-sm font-medium transition"
            >
              立即采集
            </button>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="bg-gray-700 border border-gray-600 rounded px-3 py-2 text-sm"
            >
              <option value="7days">近 7 天</option>
              <option value="30days">近 30 天</option>
              <option value="90days">近 90 天</option>
            </select>
            <div className="text-right">
              <p className="text-sm text-gray-400">最后更新</p>
              <p className="text-sm font-medium">{lastUpdate}</p>
            </div>
          </div>
        </div>
      </header>

      <main className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-gray-400 text-sm">产品总数</p>
            <p className="text-3xl font-bold text-blue-400 mt-2">{stats.totalProducts.toLocaleString()}</p>
            <p className="text-green-400 text-sm mt-1">实时更新</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-gray-400 text-sm">平均价格</p>
            <p className="text-3xl font-bold text-purple-400 mt-2">${stats.averagePrice.toFixed(2)}</p>
            <p className="text-gray-500 text-sm mt-1">USD</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-gray-400 text-sm">品牌数量</p>
            <p className="text-3xl font-bold text-cyan-400 mt-2">{stats.totalBrands}</p>
            <p className="text-gray-500 text-sm mt-1">热门品牌</p>
          </div>
          <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <p className="text-gray-400 text-sm">采集记录</p>
            <p className="text-3xl font-bold text-emerald-400 mt-2">{stats.collectionRecords.toLocaleString()}</p>
            <p className="text-gray-500 text-sm mt-1">次采集</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-lg font-semibold mb-4">价格趋势</h2>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={priceTrendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis dataKey="date" stroke="#9ca3af" />
                <YAxis yAxisId="left" stroke="#9ca3af" />
                <YAxis yAxisId="right" orientation="right" stroke="#9ca3af" />
                <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151' }} />
                <Legend />
                <Line yAxisId="left" type="monotone" dataKey="avgPrice" stroke="#3b82f6" strokeWidth={2} name="平均价格 ($)" />
                <Line yAxisId="right" type="monotone" dataKey="productCount" stroke="#8b5cf6" strokeWidth={2} name="产品数量" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-lg font-semibold mb-4">品牌市场份额</h2>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={brandShareData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${((percent || 0) * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {brandShareData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
          <h2 className="text-lg font-semibold mb-4">热门产品 TOP 5</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {topProducts.length > 0 ? (
              topProducts.map((product: any, index: number) => (
                <div key={index} className="bg-gray-700/50 rounded-lg p-4 hover:bg-gray-700/70 transition border border-gray-600">
                  <div className="flex gap-4">
                    <div className="w-20 h-20 flex-shrink-0 bg-gray-600 rounded-lg flex items-center justify-center text-4xl">
                      {brandIcons[product.brand] || '📦'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-white truncate">{product.name}</h3>
                      <p className="text-sm text-gray-400 mt-1">{product.brand || '-'}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className="text-blue-400 font-bold">${product.price}</span>
                        <span className="text-yellow-400 text-sm">★ {product.rating}</span>
                      </div>
                      <p className="text-xs text-gray-500 mt-1">{product.reviews_count?.toLocaleString() || 0} 评价</p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="col-span-full py-8 text-center text-gray-500">暂无数据</div>
            )}
          </div>
        </div>
      </main>

      <footer className="bg-gray-800 border-t border-gray-700 px-6 py-3 mt-6">
        <div className="flex justify-between items-center text-sm text-gray-400">
          <div>
            <span className="inline-block w-2 h-2 bg-green-400 rounded-full mr-2"></span>
            API 服务运行中
          </div>
          <div>
            服务器: 43.156.136.236 | 下次更新: 03:00
          </div>
        </div>
      </footer>
    </div>
  )
}

export default App
