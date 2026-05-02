<script setup>
import { ref, onMounted, onUnmounted, provide } from 'vue'
import MineMap from './components/MineMap.vue'
import Sidebar from './components/Sidebar.vue'
import { IndexedDBManager } from './utils/indexeddb.js'
import { KrigingWorker } from './utils/krigingWorker.js'

const indexedDB = new IndexedDBManager()
const krigingWorker = new KrigingWorker()

const sensors = ref([])
const persons = ref([])
const gasData = ref([])
const workerStatus = ref('idle')
const alertCount = ref(0)
const personCount = ref(0)
const sensorCount = ref(0)

const mapCenter = ref([0, 0])
const mapZoom = ref(18)

provide('sensors', sensors)
provide('persons', persons)
provide('gasData', gasData)
provide('workerStatus', workerStatus)

let updateInterval = null

onMounted(async () => {
  await indexedDB.init()
  
  await loadInitialData()
  
  startSimulation()
  
  krigingWorker.onStatusChange((status) => {
    workerStatus.value = status
  })
})

onUnmounted(() => {
  if (updateInterval) {
    clearInterval(updateInterval)
  }
  krigingWorker.terminate()
})

async function loadInitialData() {
  const storedSensors = await indexedDB.getSensors()
  const storedPersons = await indexedDB.getPersons()
  
  if (storedSensors.length > 0) {
    sensors.value = storedSensors
  } else {
    sensors.value = generateInitialSensors()
    for (const sensor of sensors.value) {
      await indexedDB.saveSensor(sensor)
    }
  }
  
  if (storedPersons.length > 0) {
    persons.value = storedPersons
  } else {
    persons.value = generateInitialPersons()
    for (const person of persons.value) {
      await indexedDB.savePerson(person)
    }
  }
  
  personCount.value = persons.value.length
  sensorCount.value = sensors.value.length
  
  updateAlertCount()
}

function generateInitialSensors() {
  const tunnelSegments = [
    { name: '主井筒', path: [[0, -50], [0, 0], [0, 50]], depth: 0 },
    { name: '东翼巷道', path: [[0, 50], [40, 50], [80, 50]], depth: 50 },
    { name: '西翼巷道', path: [[0, 50], [-40, 50], [-80, 50]], depth: 50 },
    { name: '南翼巷道', path: [[0, 0], [0, -40], [0, -80]], depth: -40 },
    { name: '采煤工作面', path: [[80, 50], [100, 50], [100, 30], [100, 10]], depth: 50 },
    { name: '掘进工作面', path: [[-80, 50], [-100, 50], [-100, 30]], depth: 50 },
    { name: '回风巷道', path: [[0, -50], [-30, -50], [-60, -50], [-80, -50]], depth: -50 },
    { name: '运输巷道', path: [[0, 0], [60, 0], [100, 0]], depth: 0 }
  ]
  
  const sensorTypes = ['瓦斯', '一氧化碳', '温度', '湿度', '风速', '氧气']
  const sensors = []
  let id = 1
  
  for (const segment of tunnelSegments) {
    for (let i = 0; i < segment.path.length - 1; i++) {
      const start = segment.path[i]
      const end = segment.path[i + 1]
      const midX = (start[0] + end[0]) / 2
      const midY = (start[1] + end[1]) / 2
      
      const sensorType = sensorTypes[id % sensorTypes.length]
      const baseValue = sensorType === '瓦斯' ? 0.5 + Math.random() * 0.3 : 
                        sensorType === '一氧化碳' ? 10 + Math.random() * 5 :
                        sensorType === '温度' ? 25 + Math.random() * 3 :
                        sensorType === '湿度' ? 60 + Math.random() * 10 :
                        sensorType === '风速' ? 2 + Math.random() * 1.5 :
                        20 + Math.random() * 1
      
      sensors.push({
        id: `S${String(id).padStart(3, '0')}`,
        type: sensorType,
        position: [midX, midY],
        value: baseValue,
        unit: sensorType === '瓦斯' ? '%' : 
              sensorType === '一氧化碳' ? 'ppm' : 
              sensorType === '温度' ? '°C' : 
              sensorType === '湿度' ? '%' : 
              sensorType === '风速' ? 'm/s' : '%',
        threshold: sensorType === '瓦斯' ? 0.8 : 
                    sensorType === '一氧化碳' ? 24 : 
                    sensorType === '温度' ? 35 : 
                    sensorType === '湿度' ? 80 : 
                    sensorType === '风速' ? 8 : 18,
        status: baseValue > (sensorType === '瓦斯' ? 0.8 : sensorType === '一氧化碳' ? 24 : 35) ? 'warning' : 'normal',
        tunnel: segment.name,
        depth: segment.depth,
        lastUpdate: Date.now()
      })
      id++
    }
  }
  
  return sensors
}

function generateInitialPersons() {
  const persons = []
  const positions = [
    { pos: [0, 0], name: '张伟', role: '安全员' },
    { pos: [40, 50], name: '李明', role: '采煤工' },
    { pos: [-40, 50], name: '王强', role: '掘进工' },
    { pos: [0, -40], name: '赵刚', role: '通风工' },
    { pos: [100, 50], name: '刘洋', role: '班组长' },
    { pos: [-100, 50], name: '陈杰', role: '技术员' },
    { pos: [60, 0], name: '周磊', role: '运输工' },
    { pos: [0, -80], name: '吴涛', role: '安检员' }
  ]
  
  for (let i = 0; i < positions.length; i++) {
    persons.push({
      id: `P${String(i + 1).padStart(3, '0')}`,
      name: positions[i].name,
      role: positions[i].role,
      position: positions[i].pos,
      heartRate: 70 + Math.floor(Math.random() * 20),
      bodyTemp: 36.2 + Math.random() * 0.8,
      status: 'normal',
      lastUpdate: Date.now()
    })
  }
  
  return persons
}

function startSimulation() {
  updateInterval = setInterval(async () => {
    await simulateGasDiffusion()
    await updatePersonPositions()
    updateAlertCount()
  }, 2000)
}

async function simulateGasDiffusion() {
  const gasSensors = sensors.value.filter(s => s.type === '瓦斯')
  
  if (gasSensors.length === 0) return
  
  const points = gasSensors.map(s => ({
    x: s.position[0],
    y: s.position[1],
    value: s.value
  }))
  
  workerStatus.value = 'processing'
  
  const gridData = await krigingWorker.interpolate(points, 100, 100, {
    minX: -120, maxX: 120,
    minY: -100, maxY: 100
  })
  
  gasData.value = gridData
  
  for (const sensor of gasSensors) {
    const fluctuation = (Math.random() - 0.5) * 0.05
    sensor.value = Math.max(0, Math.min(2, sensor.value + fluctuation))
    sensor.status = sensor.value > sensor.threshold ? 'danger' : 
                    sensor.value > sensor.threshold * 0.8 ? 'warning' : 'normal'
    sensor.lastUpdate = Date.now()
    
    await indexedDB.saveSensorReading({
      sensorId: sensor.id,
      value: sensor.value,
      timestamp: Date.now()
    })
  }
  
  workerStatus.value = 'idle'
}

async function updatePersonPositions() {
  for (const person of persons.value) {
    const moveRange = 5
    const dx = (Math.random() - 0.5) * moveRange
    const dy = (Math.random() - 0.5) * moveRange
    
    person.position = [
      Math.max(-120, Math.min(120, person.position[0] + dx)),
      Math.max(-100, Math.min(100, person.position[1] + dy))
    ]
    
    person.heartRate = Math.max(60, Math.min(120, person.heartRate + Math.floor((Math.random() - 0.5) * 5)))
    person.bodyTemp = Math.max(36, Math.min(38, person.bodyTemp + (Math.random() - 0.5) * 0.2))
    person.lastUpdate = Date.now()
    
    const nearbyDanger = sensors.value.some(s => {
      if (s.type !== '瓦斯') return false
      const dist = Math.sqrt(
        Math.pow(s.position[0] - person.position[0], 2) +
        Math.pow(s.position[1] - person.position[1], 2)
      )
      return dist < 15 && s.value > 0.6
    })
    
    person.status = nearbyDanger ? 'alert' : 'normal'
    
    await indexedDB.savePersonLocation({
      personId: person.id,
      position: person.position,
      timestamp: Date.now()
    })
  }
}

function updateAlertCount() {
  alertCount.value = sensors.value.filter(s => s.status === 'danger' || s.status === 'warning').length +
                     persons.value.filter(p => p.status === 'alert').length
}
</script>

<template>
  <div class="app-container">
    <header class="header">
      <div class="header-title">矿井安全数字孪生系统</div>
      <div class="header-stats">
        <div class="stat-item">
          <span class="stat-value" :class="{ danger: alertCount > 3 }">{{ alertCount }}</span>
          <span class="stat-label">报警数</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">{{ personCount }}</span>
          <span class="stat-label">作业人员</span>
        </div>
        <div class="stat-item">
          <span class="stat-value">{{ sensorCount }}</span>
          <span class="stat-label">传感器</span>
        </div>
      </div>
    </header>
    
    <main class="main-content">
      <MineMap 
        :sensors="sensors" 
        :persons="persons"
        :gasData="gasData"
        :center="mapCenter"
        :zoom="mapZoom"
      />
      <Sidebar 
        :sensors="sensors"
        :workerStatus="workerStatus"
      />
    </main>
  </div>
</template>