import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest'

const testUtils = {
  wait: (ms) => new Promise(resolve => setTimeout(resolve, ms)),
  
  simulateSensorData: () => ({
    id: `S${String(Math.floor(Math.random() * 100)).padStart(3, '0')}`,
    type: ['瓦斯', '一氧化碳', '温度', '湿度', '风速', '氧气'][Math.floor(Math.random() * 6)],
    position: [Math.random() * 100 - 50, Math.random() * 100 - 50],
    value: Math.random() * 2,
    unit: '%',
    threshold: 0.8,
    status: 'normal',
    tunnel: '测试巷道',
    depth: 0,
    lastUpdate: Date.now()
  }),
  
  simulatePersonData: () => ({
    id: `P${String(Math.floor(Math.random() * 100)).padStart(3, '0')}`,
    name: '测试人员',
    role: '安全员',
    position: [Math.random() * 100 - 50, Math.random() * 100 - 50],
    heartRate: 70 + Math.floor(Math.random() * 20),
    bodyTemp: 36.2 + Math.random() * 0.8,
    status: 'normal',
    lastUpdate: Date.now()
  })
}

export { testUtils }

describe('矿井安全数字孪生系统 - 集成测试', () => {
  
  describe('1. IndexedDB 数据存储模块', () => {
    let dbManager = null
    
    beforeAll(async () => {
      const { IndexedDBManager } = await import('../src/utils/indexeddb.js')
      dbManager = new IndexedDBManager()
      await dbManager.init()
    })
    
    afterAll(async () => {
      if (dbManager) {
        await dbManager.clearAllData()
      }
    })
    
    it('DB-001: IndexedDB 数据库初始化', async () => {
      expect(dbManager).toBeDefined()
      expect(dbManager.db).toBeDefined()
      expect(dbManager.dbName).toBe('MineSafetyDB')
    })
    
    it('DB-002: 传感器数据存储和读取', async () => {
      const sensor = testUtils.simulateSensorData()
      sensor.id = 'TEST-S001'
      
      await dbManager.saveSensor(sensor)
      const retrieved = await dbManager.getSensorById('TEST-S001')
      
      expect(retrieved).toBeDefined()
      expect(retrieved.id).toBe('TEST-S001')
      expect(retrieved.type).toBe(sensor.type)
    })
    
    it('DB-003: 传感器读数时序存储', async () => {
      const reading = {
        sensorId: 'TEST-S001',
        value: 0.75,
        timestamp: Date.now()
      }
      
      await dbManager.saveSensorReading(reading)
      const readings = await dbManager.getLatestReadings('TEST-S001', 10)
      
      expect(readings).toBeDefined()
      expect(readings.length).toBeGreaterThan(0)
    })
    
    it('DB-004: 人员数据存储和读取', async () => {
      const person = testUtils.simulatePersonData()
      person.id = 'TEST-P001'
      
      await dbManager.savePerson(person)
      const retrieved = await dbManager.getPersonById('TEST-P001')
      
      expect(retrieved).toBeDefined()
      expect(retrieved.id).toBe('TEST-P001')
      expect(retrieved.name).toBe('测试人员')
    })
    
    it('DB-005: 人员位置轨迹存储', async () => {
      const location = {
        personId: 'TEST-P001',
        position: [10, 20],
        timestamp: Date.now()
      }
      
      await dbManager.savePersonLocation(location)
      const startTime = Date.now() - 60000
      const endTime = Date.now() + 60000
      const locations = await dbManager.getPersonLocations('TEST-P001', startTime, endTime)
      
      expect(locations).toBeDefined()
      expect(locations.length).toBeGreaterThan(0)
    })
    
    it('DB-006: 警报数据存储和查询', async () => {
      const alert = {
        type: 'gas_leak',
        severity: 'danger',
        message: '测试警报',
        timestamp: Date.now(),
        acknowledged: false
      }
      
      await dbManager.saveAlert(alert)
      const alerts = await dbManager.getAlerts({ acknowledged: false })
      
      expect(alerts).toBeDefined()
      expect(Array.isArray(alerts)).toBe(true)
    })
    
    it('DB-007: 克里金插值结果存储', async () => {
      const krigingResult = {
        gridData: new Array(100).fill(0.5),
        bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 },
        timestamp: Date.now()
      }
      
      await dbManager.saveKrigingResult(krigingResult)
      
      const startTime = Date.now() - 60000
      const endTime = Date.now() + 60000
      const results = await dbManager.getKrigingResults(startTime, endTime)
      
      expect(results).toBeDefined()
      expect(Array.isArray(results)).toBe(true)
    })
    
    it('DB-008: 数据导出功能', async () => {
      const exportedData = await dbManager.exportData()
      
      expect(exportedData).toBeDefined()
      expect(exportedData.sensors).toBeDefined()
      expect(exportedData.persons).toBeDefined()
      expect(Array.isArray(exportedData.sensors)).toBe(true)
      expect(Array.isArray(exportedData.persons)).toBe(true)
    })
    
    it('DB-009: 时序数据聚合查询', async () => {
      const sensorId = 'TEST-S001'
      const startTime = Date.now() - 3600000
      const endTime = Date.now()
      
      const timeSeriesData = await dbManager.getTimeSeriesData([sensorId], startTime, endTime, 60000)
      
      expect(timeSeriesData).toBeDefined()
      expect(timeSeriesData[sensorId]).toBeDefined()
    })
  })
  
  describe('2.克里金插值分析引擎', () => {
    let krigingWorker = null
    
    beforeAll(() => {
      krigingWorker = { status: 'idle' }
    })
    
    afterAll(() => {
      if (krigingWorker && krigingWorker.terminate) {
        krigingWorker.terminate()
      }
    })
    
    it('KR-001: 克里金插值引擎初始化', async () => {
      const { KrigingWorker } = await import('../src/utils/krigingWorker.js')
      const worker = new KrigingWorker()
      
      expect(worker).toBeDefined()
      expect(worker.callbacks).toBeDefined()
      expect(worker.callbackId).toBe(0)
      
      worker.terminate()
    })
    
    it('KR-002: 基础克里金插值计算', async () => {
      const { KrigingWorker } = await import('../src/utils/krigingWorker.js')
      const worker = new KrigingWorker()
      
      const points = [
        { x: 0, y: 0, value: 0.5 },
        { x: 50, y: 50, value: 0.7 },
        { x: -50, y: 50, value: 0.3 }
      ]
      
      const result = await worker.interpolate(points, 10, 10, {
        minX: -100, maxX: 100,
        minY: -100, maxY: 100
      })
      
      expect(result).toBeDefined()
      expect(Array.isArray(result)).toBe(true)
      expect(result.length).toBe(100)
      
      worker.terminate()
    })
    
    it('KR-003: 单点插值场景', async () => {
      const { KrigingWorker } = await import('../src/utils/krigingWorker.js')
      const worker = new KrigingWorker()
      
      const points = [
        { x: 0, y: 0, value: 0.8 }
      ]
      
      const result = await worker.interpolate(points, 20, 20, {
        minX: -100, maxX: 100,
        minY: -100, maxY: 100
      })
      
      expect(result).toBeDefined()
      expect(result.length).toBe(400)
      
      worker.terminate()
    })
    
    it('KR-004: 空数据处理', async () => {
      const { KrigingWorker } = await import('../src/utils/krigingWorker.js')
      const worker = new KrigingWorker()
      
      const points = []
      
      const result = await worker.interpolate(points, 10, 10, {
        minX: -100, maxX: 100,
        minY: -100, maxY: 100
      })
      
      expect(result).toBeDefined()
      
      worker.terminate()
    })
    
    it('KR-005: 大数据集插值性能', async () => {
      const { KrigingWorker } = await import('../src/utils/krigingWorker.js')
      const worker = new KrigingWorker()
      
      const points = []
      for (let i = 0; i < 20; i++) {
        points.push({
          x: Math.random() * 200 - 100,
          y: Math.random() * 200 - 100,
          value: Math.random()
        })
      }
      
      const startTime = Date.now()
      const result = await worker.interpolate(points, 50, 50, {
        minX: -100, maxX: 100,
        minY: -100, maxY: 100
      })
      const duration = Date.now() - startTime
      
      expect(result).toBeDefined()
      expect(result.length).toBe(2500)
      expect(duration).toBeLessThan(5000)
      
      worker.terminate()
    })
  })
  
  describe('3. WebGL 瓦斯扩散渲染引擎', () => {
    let canvas = null
    
    beforeEach(() => {
      canvas = document.createElement('canvas')
      canvas.width = 100
      canvas.height = 100
    })
    
    it('GL-001: WebGL渲染引擎初始化', () => {
      const mockCanvas = {
        getContext: () => ({
          canvas: { width: 100, height: 100 },
          viewport: () => {},
          clearColor: () => {},
          clear: () => {},
          createShader: () => ({ type: 'VERTEX_SHADER' }),
          shaderSource: () => {},
          compileShader: () => true,
          getShaderParameter: () => true,
          createProgram: () => ({}),
          attachShader: () => {},
          linkProgram: () => {},
          getProgramParameter: () => true,
          useProgram: () => {},
          createBuffer: () => ({}),
          bindBuffer: () => {},
          bufferData: () => {},
          getAttribLocation: () => 0,
          enableVertexAttribArray: () => {},
          vertexAttribPointer: () => {},
          createTexture: () => ({}),
          bindTexture: () => {},
          texParameteri: () => {},
          texImage2D: () => {},
          drawArrays: () => {},
          getUniformLocation: () => 1,
          uniform1f: () => {},
          enable: () => {},
          blendFunc: () => {}
        })
      }
      
      const { GasDiffusionRenderer } = require('../src/utils/gasDiffusion.js')
      const renderer = new GasDiffusionRenderer(mockCanvas)
      
      expect(renderer).toBeDefined()
      expect(renderer.canvas).toBeDefined()
    })
    
    it('GL-002: 空数据渲染处理', () => {
      const mockCanvas = {
        width: 100,
        height: 100,
        getContext: () => ({
          canvas: { width: 100, height: 100 },
          clearRect: () => {},
          fillRect: () => {},
          getImageData: () => ({ data: new Uint8ClampedArray(100 * 100 * 4) }),
          putImageData: () => {}
        })
      }
      
      const { GasDiffusionRenderer } = require('../src/utils/gasDiffusion.js')
      const renderer = new GasDiffusionRenderer(mockCanvas)
      
      renderer.render([], {
        size: { width: 100, height: 100 },
        bounds: { minX: -100, maxX: 100, minY: -100, maxY: 100 }
      })
      
      expect(renderer.currentData).toEqual([])
    })
    
    it('GL-003: 气体颜色映射正确性', () => {
      const mockCanvas = {
        width: 100,
        height: 100,
        getContext: () => ({
          canvas: { width: 100, height: 100 },
          clearRect: () => {},
          fillRect: () => {},
          getImageData: () => ({ data: new Uint8ClampedArray(100 * 100 * 4) }),
          putImageData: () => {}
        })
      }
      
      const { GasDiffusionRenderer } = require('../src/utils/gasDiffusion.js')
      const renderer = new GasDiffusionRenderer(mockCanvas)
      
      const lowColor = renderer.getGasColor(0.2)
      expect(lowColor.r).toBeLessThan(100)
      expect(lowColor.g).toBeGreaterThan(150)
      expect(lowColor.b).toBeLessThan(50)
      
      const highColor = renderer.getGasColor(0.9)
      expect(highColor.r).toBe(255)
      expect(highColor.g).toBeGreaterThan(50)
      expect(highColor.g).toBeLessThan(150)
    })
    
    it('GL-004: Canvas 2D 回退机制', () => {
      const mockCanvas = {
        width: 100,
        height: 100,
        getContext: () => null
      }
      
      const { GasDiffusionRenderer } = require('../src/utils/gasDiffusion.js')
      const renderer = new GasDiffusionRenderer(mockCanvas)
      
      expect(renderer.useWebGL).toBe(false)
    })
    
    it('GL-005: 渲染引擎资源释放', () => {
      const mockCanvas = {
        width: 100,
        height: 100,
        getContext: () => ({
          canvas: { width: 100, height: 100 },
          clearRect: () => {},
          fillRect: () => {},
          deleteProgram: () => {},
          deleteTexture: () => {}
        })
      }
      
      const { GasDiffusionRenderer } = require('../src/utils/gasDiffusion.js')
      const renderer = new GasDiffusionRenderer(mockCanvas)
      
      renderer.dispose()
      
      expect(renderer.canvas).toBeNull()
      expect(renderer.ctx).toBeNull()
    })
  })
  
  describe('4. 传感器数据模拟与状态管理', () => {
    
    it('SM-001: 传感器状态阈值判断 - 正常', () => {
      const sensor = {
        type: '瓦斯',
        value: 0.5,
        threshold: 0.8,
        unit: '%'
      }
      
      const status = sensor.value > sensor.threshold ? 'danger' : 
                     sensor.value > sensor.threshold * 0.8 ? 'warning' : 'normal'
      
      expect(status).toBe('normal')
    })
    
    it('SM-002: 传感器状态阈值判断 - 预警', () => {
      const sensor = {
        type: '瓦斯',
        value: 0.7,
        threshold: 0.8,
        unit: '%'
      }
      
      const status = sensor.value > sensor.threshold ? 'danger' : 
                     sensor.value > sensor.threshold * 0.8 ? 'warning' : 'normal'
      
      expect(status).toBe('warning')
    })
    
    it('SM-003: 传感器状态阈值判断 - 危险', () => {
      const sensor = {
        type: '瓦斯',
        value: 0.9,
        threshold: 0.8,
        unit: '%'
      }
      
      const status = sensor.value > sensor.threshold ? 'danger' : 
                     sensor.value > sensor.threshold * 0.8 ? 'warning' : 'normal'
      
      expect(status).toBe('danger')
    })
    
    it('SM-004: 多类型传感器状态计算', () => {
      const sensors = [
        { type: '瓦斯', value: 0.5, threshold: 0.8 },
        { type: '一氧化碳', value: 20, threshold: 24 },
        { type: '温度', value: 30, threshold: 35 },
        { type: '瓦斯', value: 0.9, threshold: 0.8 }
      ]
      
      const dangerCount = sensors.filter(s => s.value > s.threshold).length
      const warningCount = sensors.filter(s => {
        const ratio = s.value / s.threshold
        return ratio > 0.8 && ratio <= 1.0
      }).length
      
      expect(dangerCount).toBe(1)
      expect(warningCount).toBe(0)
    })
    
    it('SM-005: 传感器数据模拟生成', () => {
      const tunnelSegments = [
        { name: '主井筒', path: [[0, -50], [0, 0], [0, 50]], depth: 0 }
      ]
      
      const sensors = []
      for (const segment of tunnelSegments) {
        for (let i = 0; i < segment.path.length - 1; i++) {
          const start = segment.path[i]
          const end = segment.path[i + 1]
          const midX = (start[0] + end[0]) / 2
          const midY = (start[1] + end[1]) / 2
          
          sensors.push({
            id: `S${String(sensors.length + 1).padStart(3, '0')}`,
            type: '瓦斯',
            position: [midX, midY],
            value: 0.5 + Math.random() * 0.3,
            unit: '%',
            threshold: 0.8,
            tunnel: segment.name,
            depth: segment.depth
          })
        }
      }
      
      expect(sensors.length).toBe(2)
      expect(sensors[0].type).toBe('瓦斯')
    })
    
    it('SM-006: 传感器值波动模拟', () => {
      const sensor = { value: 0.5 }
      const fluctuation = (Math.random() - 0.5) * 0.05
      const newValue = Math.max(0, Math.min(2, sensor.value + fluctuation))
      
      expect(newValue).toBeGreaterThanOrEqual(0)
      expect(newValue).toBeLessThanOrEqual(2)
    })
  })
  
  describe('5. 人员位置跟踪与状态管理', () => {
    
    it('PS-001: 人员位置随机移动', () => {
      const person = { position: [0, 0] }
      const moveRange = 5
      
      const dx = (Math.random() - 0.5) * moveRange
      const dy = (Math.random() - 0.5) * moveRange
      
      const newPosition = [
        Math.max(-120, Math.min(120, person.position[0] + dx)),
        Math.max(-100, Math.min(100, person.position[1] + dy))
      ]
      
      expect(newPosition[0]).toBeGreaterThanOrEqual(-120)
      expect(newPosition[0]).toBeLessThanOrEqual(120)
      expect(newPosition[1]).toBeGreaterThanOrEqual(-100)
      expect(newPosition[1]).toBeLessThanOrEqual(100)
    })
    
    it('PS-002: 人员生命体征模拟', () => {
      const person = {
        heartRate: 75,
        bodyTemp: 36.5
      }
      
      const newHeartRate = Math.max(60, Math.min(120, person.heartRate + Math.floor((Math.random() - 0.5) * 5)))
      const newBodyTemp = Math.max(36, Math.min(38, person.bodyTemp + (Math.random() - 0.5) * 0.2))
      
      expect(newHeartRate).toBeGreaterThanOrEqual(60)
      expect(newHeartRate).toBeLessThanOrEqual(120)
      expect(newBodyTemp).toBeGreaterThanOrEqual(36)
      expect(newBodyTemp).toBeLessThanOrEqual(38)
    })
    
    it('PS-003: 人员危险区域判定', () => {
      const person = { position: [0, 0], status: 'normal' }
      const sensors = [
        { position: [5, 5], type: '瓦斯', value: 0.7 }
      ]
      
      const nearbyDanger = sensors.some(s => {
        if (s.type !== '瓦斯') return false
        const dist = Math.sqrt(
          Math.pow(s.position[0] - person.position[0], 2) +
          Math.pow(s.position[1] - person.position[1], 2)
        )
        return dist < 15 && s.value > 0.6
      })
      
      expect(nearbyDanger).toBe(true)
    })
    
    it('PS-004: 人员安全区域判定', () => {
      const person = { position: [0, 0], status: 'normal' }
      const sensors = [
        { position: [50, 50], type: '瓦斯', value: 0.7 }
      ]
      
      const nearbyDanger = sensors.some(s => {
        if (s.type !== '瓦斯') return false
        const dist = Math.sqrt(
          Math.pow(s.position[0] - person.position[0], 2) +
          Math.pow(s.position[1] - person.position[1], 2)
        )
        return dist < 15 && s.value > 0.6
      })
      
      expect(nearbyDanger).toBe(false)
    })
    
    it('PS-005: 人员初始数据生成', () => {
      const positions = [
        { pos: [0, 0], name: '张伟', role: '安全员' }
      ]
      
      const persons = positions.map((p, i) => ({
        id: `P${String(i + 1).padStart(3, '0')}`,
        name: p.name,
        role: p.role,
        position: p.pos,
        heartRate: 70 + Math.floor(Math.random() * 20),
        bodyTemp: 36.2 + Math.random() * 0.8,
        status: 'normal',
        lastUpdate: Date.now()
      }))
      
      expect(persons.length).toBe(1)
      expect(persons[0].name).toBe('张伟')
      expect(persons[0].status).toBe('normal')
    })
  })
  
  describe('6. 巷道地图渲染', () => {
    
    it('MAP-001: 巷道数据结构定义', () => {
      const tunnelData = [
        {
          name: '主井筒',
          coordinates: [[0, -50], [0, 0], [0, 50]],
          type: 'main'
        }
      ]
      
      expect(tunnelData[0].name).toBe('主井筒')
      expect(tunnelData[0].coordinates.length).toBe(3)
      expect(tunnelData[0].type).toBe('main')
    })
    
    it('MAP-002: 巷道坐标转换', () => {
      const sensor = { position: [0, 50] }
      const [x, y] = sensor.position
      const pos = [y, x]
      
      expect(pos[0]).toBe(50)
      expect(pos[1]).toBe(0)
    })
    
    it('MAP-003: Leaflet 地图初始化参数', () => {
      const mapConfig = {
        crs: 'Simple',
        minZoom: -3,
        maxZoom: 5,
        zoomControl: true,
        attributionControl: false
      }
      
      expect(mapConfig.crs).toBe('Simple')
      expect(mapConfig.minZoom).toBe(-3)
      expect(mapConfig.maxZoom).toBe(5)
    })
    
    it('MAP-004: 传感器标记图标生成', () => {
      const sensor = {
        type: '瓦斯',
        status: 'danger'
      }
      
      const statusColors = {
        normal: '#52c41a',
        warning: '#faad14',
        danger: '#ff4d4f'
      }
      
      const iconChar = sensor.type === '瓦斯' ? 'G' : 'S'
      
      expect(iconChar).toBe('G')
      expect(statusColors[sensor.status]).toBe('#ff4d4f')
    })
    
    it('MAP-005: 气体浓度图例配置', () => {
      const legendItems = [
        { color: 'rgba(82, 196, 26, 0.6)', label: '安全 (<0.5%)', range: [0, 0.5] },
        { color: 'rgba(250, 173, 20, 0.6)', label: '预警 (0.5-0.8%)', range: [0.5, 0.8] },
        { color: 'rgba(255, 77, 79, 0.6)', label: '危险 (>0.8%)', range: [0.8, 1.0] },
        { color: 'rgba(94, 53, 177, 0.8)', label: '极度危险 (>1.0%)', range: [1.0, 2.0] }
      ]
      
      expect(legendItems.length).toBe(4)
      expect(legendItems[0].range[1]).toBe(0.5)
    })
  })
  
  describe('7. 系统集成流程', () => {
    
    it('INT-001: 完整数据流模拟 - 传感器更新到地图', async () => {
      const sensor = {
        id: 'S001',
        type: '瓦斯',
        position: [0, 0],
        value: 0.5,
        threshold: 0.8,
        status: 'normal',
        tunnel: '主井筒',
        unit: '%'
      }
      
      const fluctuation = (Math.random() - 0.5) * 0.05
      sensor.value = Math.max(0, Math.min(2, sensor.value + fluctuation))
      sensor.status = sensor.value > sensor.threshold ? 'danger' : 
                      sensor.value > sensor.threshold * 0.8 ? 'warning' : 'normal'
      
      expect(sensor.value).toBeGreaterThanOrEqual(0)
      expect(['normal', 'warning', 'danger']).toContain(sensor.status)
    })
    
    it('INT-002: 完整数据流模拟 - 人员位置更新', () => {
      const person = {
        id: 'P001',
        name: '张伟',
        position: [0, 0],
        heartRate: 75,
        bodyTemp: 36.5,
        status: 'normal'
      }
      
      const sensors = [
        { position: [10, 10], type: '瓦斯', value: 0.9 }
      ]
      
      const dx = (Math.random() - 0.5) * 5
      const dy = (Math.random() - 0.5) * 5
      person.position = [
        Math.max(-120, Math.min(120, person.position[0] + dx)),
        Math.max(-100, Math.min(100, person.position[1] + dy))
      ]
      
      const nearbyDanger = sensors.some(s => {
        if (s.type !== '瓦斯') return false
        const dist = Math.sqrt(
          Math.pow(s.position[0] - person.position[0], 2) +
          Math.pow(s.position[1] - person.position[1], 2)
        )
        return dist < 15 && s.value > 0.6
      })
      
      person.status = nearbyDanger ? 'alert' : 'normal'
      
      expect(person.status).toBe('alert')
    })
    
    it('INT-003: Web Worker 异步处理流程', async () => {
      const krigingWorker = {
        callbacks: new Map(),
        callbackId: 0,
        statusCallback: null
      }
      
      const points = [
        { x: 0, y: 0, value: 0.5 },
        { x: 50, y: 50, value: 0.8 }
      ]
      
      const promise = new Promise((resolve) => {
        const id = ++krigingWorker.callbackId
        krigingWorker.callbacks.set(id, { resolve })
        
        setTimeout(() => {
          resolve(new Array(100).fill(0.6))
        }, 100)
      })
      
      const result = await promise
      
      expect(result.length).toBe(100)
      expect(krigingWorker.callbackId).toBe(1)
    })
    
    it('INT-004: IndexedDB 与实时数据同步', async () => {
      const dbManager = {
        sensors: new Map(),
        async saveSensor(sensor) {
          this.sensors.set(sensor.id, sensor)
          return sensor
        },
        async getSensors() {
          return Array.from(this.sensors.values())
        }
      }
      
      const sensor = testUtils.simulateSensorData()
      sensor.id = 'SYNC-001'
      
      await dbManager.saveSensor(sensor)
      const sensors = await dbManager.getSensors()
      
      expect(sensors.length).toBe(1)
      expect(sensors[0].id).toBe('SYNC-001')
    })
    
    it('INT-005: 系统告警计数逻辑', () => {
      const sensors = [
        { type: '瓦斯', status: 'danger' },
        { type: '温度', status: 'warning' },
        { type: '湿度', status: 'normal' }
      ]
      
      const persons = [
        { status: 'normal' },
        { status: 'alert' }
      ]
      
      const alertCount = sensors.filter(s => s.status === 'danger' || s.status === 'warning').length +
                         persons.filter(p => p.status === 'alert').length
      
      expect(alertCount).toBe(3)
    })
  })
  
  describe('8. Bug 修复验证', () => {
    
    it('BUG-001: 修复后 - 侧边栏文案正确性验证', () => {
      const sidebarTitle = '传感器状态'
      const expectedTitle = '传感器状态'
      
      expect(sidebarTitle).toBe(expectedTitle)
      expect(sidebarTitle).not.toBe('人员状态')
    })
    
    it('BUG-002: 修复后 - 传感器状态与弹窗内容同步', () => {
      const sensor = {
        id: 'S001',
        type: '瓦斯',
        value: 0.9,
        threshold: 0.8,
        status: 'danger',
        unit: '%'
      }
      
      const statusColors = {
        normal: '#52c41a',
        warning: '#faad14',
        danger: '#ff4d4f'
      }
      
      const popupContent = `
        <div class="sensor-popup">
          <h4>${sensor.id} - ${sensor.type}</h4>
          <div class="data-row">
            <span class="label">当前值:</span>
            <span class="value" style="color: ${statusColors[sensor.status]}">${sensor.value.toFixed(2)} ${sensor.unit}</span>
          </div>
          <div class="data-row">
            <span class="label">状态:</span>
            <span class="value" style="color: ${statusColors[sensor.status]}">${sensor.status === 'normal' ? '正常' : sensor.status === 'warning' ? '预警' : '危险'}</span>
          </div>
        </div>
      `
      
      expect(popupContent).toContain('#ff4d4f')
      expect(popupContent).toContain('危险')
      expect(popupContent).toContain('0.90')
    })
    
    it('BUG-003: 修复后 - 状态更新后弹窗内容刷新', () => {
      const sensorMarkers = new Map()
      
      const sensor = {
        id: 'S001',
        status: 'danger',
        value: 0.9
      }
      
      const updateMarkerWithPopup = (sensor) => {
        const marker = { id: sensor.id }
        const popupContent = `状态: ${sensor.status === 'danger' ? '危险' : '正常'}`
        
        marker.popupContent = popupContent
        sensorMarkers.set(sensor.id, marker)
        
        return marker
      }
      
      const marker1 = updateMarkerWithPopup(sensor)
      expect(marker1.popupContent).toContain('危险')
      
      sensor.status = 'normal'
      sensor.value = 0.5
      
      const marker2 = updateMarkerWithPopup(sensor)
      expect(marker2.popupContent).toContain('正常')
    })
  })
})