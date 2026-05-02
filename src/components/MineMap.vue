<script setup>
import { ref, onMounted, onUnmounted, watch, nextTick } from 'vue'
import L from 'leaflet'
import { GasDiffusionRenderer } from '../utils/gasDiffusion.js'

const props = defineProps({
  sensors: {
    type: Array,
    default: () => []
  },
  persons: {
    type: Array,
    default: () => []
  },
  gasData: {
    type: Array,
    default: () => []
  },
  center: {
    type: Array,
    default: () => [0, 0]
  },
  zoom: {
    type: Number,
    default: 18
  }
})

const mapContainer = ref(null)
const canvasOverlay = ref(null)

let map = null
let gasRenderer = null
let tunnelLayer = null
let sensorMarkers = {}
let personMarkers = {}

const tunnelData = [
  {
    name: '主井筒',
    coordinates: [[0, -50], [0, 0], [0, 50]],
    type: 'main'
  },
  {
    name: '东翼巷道',
    coordinates: [[0, 50], [40, 50], [80, 50]],
    type: 'secondary'
  },
  {
    name: '西翼巷道',
    coordinates: [[0, 50], [-40, 50], [-80, 50]],
    type: 'secondary'
  },
  {
    name: '南翼巷道',
    coordinates: [[0, 0], [0, -40], [0, -80]],
    type: 'secondary'
  },
  {
    name: '采煤工作面',
    coordinates: [[80, 50], [100, 50], [100, 30], [100, 10]],
    type: 'workface'
  },
  {
    name: '掘进工作面',
    coordinates: [[80, 50], [-100, 50], [-100, 30]],
    type: 'workface'
  },
  {
    name: '回风巷道',
    coordinates: [[0, -50], [-30, -50], [-60, -50], [-80, -50]],
    type: 'secondary'
  },
  {
    name: '运输巷道',
    coordinates: [[0, 0], [60, 0], [100, 0]],
    type: 'secondary'
  }
]

onMounted(() => {
  initMap()
  initGasRenderer()
  drawTunnels()
})

onUnmounted(() => {
  if (map) {
    map.remove()
    map = null
  }
  if (gasRenderer) {
    gasRenderer.dispose()
    gasRenderer = null
  }
})

function initMap() {
  map = L.map(mapContainer.value, {
    crs: L.CRS.Simple,
    minZoom: -3,
    maxZoom: 5,
    zoomControl: true,
    attributionControl: false
  })

  const bounds = [[-150, -150], [150, 150]]
  
  L.imageOverlay('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMDAiIGhlaWdodD0iMTAwIj48cmVjdCB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgZmlsbD0iIzFhMWExYSIvPjwvc3ZnPg==', bounds).addTo(map)
  
  map.fitBounds(bounds)
  
  map.on('move', updateGasOverlay)
  map.on('zoom', updateGasOverlay)
}

function initGasRenderer() {
  nextTick(() => {
    if (canvasOverlay.value) {
      gasRenderer = new GasDiffusionRenderer(canvasOverlay.value)
    }
  })
}

function drawTunnels() {
  tunnelLayer = L.layerGroup().addTo(map)
  
  const tunnelColors = {
    main: '#1890ff',
    secondary: '#096dd9',
    workface: '#fa8c16'
  }
  
  for (const tunnel of tunnelData) {
    const polyline = L.polyline(tunnel.coordinates, {
      color: tunnelColors[tunnel.type] || '#1890ff',
      weight: tunnel.type === 'main' ? 10 : 6,
      opacity: 0.9,
      lineCap: 'round',
      lineJoin: 'round'
    })
    
    polyline.bindTooltip(tunnel.name, {
      permanent: false,
      direction: 'center',
      className: 'tunnel-tooltip'
    })
    
    tunnelLayer.addLayer(polyline)
  }
}

function updateSensorMarkers() {
  for (const sensor of props.sensors) {
    const [x, y] = sensor.position
    const pos = [y, x]
    
    const statusColors = {
      normal: '#52c41a',
      warning: '#faad14',
      danger: '#ff4d4f'
    }
    
    const iconHtml = `
      <div style="
        width: 24px;
        height: 24px;
        background: ${statusColors[sensor.status]};
        border: 2px solid white;
        border-radius: 50%;
        box-shadow: 0 2px 6px rgba(0,0,0,0.3);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 10px;
        color: white;
        font-weight: bold;
      ">
        ${sensor.type === '瓦斯' ? 'G' : 
          sensor.type === '一氧化碳' ? 'C' : 
          sensor.type === '温度' ? 'T' : 
          sensor.type === '湿度' ? 'H' : 
          sensor.type === '风速' ? 'W' : 'O'}
      </div>
    `
    
    const icon = L.divIcon({
      html: iconHtml,
      className: 'sensor-marker-icon',
      iconSize: [24, 24],
      iconAnchor: [12, 12]
    })
    
    const popupContent = `
      <div class="sensor-popup">
        <h4>${sensor.id} - ${sensor.type}</h4>
        <div class="data-row">
          <span class="label">当前值:</span>
          <span class="value" style="color: ${statusColors[sensor.status]}">${sensor.value.toFixed(2)} ${sensor.unit}</span>
        </div>
        <div class="data-row">
          <span class="label">阈值:</span>
          <span class="value">${sensor.threshold} ${sensor.unit}</span>
        </div>
        <div class="data-row">
          <span class="label">位置:</span>
          <span class="value">${sensor.tunnel}</span>
        </div>
        <div class="data-row">
          <span class="label">状态:</span>
          <span class="value" style="color: ${statusColors[sensor.status]}">${sensor.status === 'normal' ? '正常' : sensor.status === 'warning' ? '预警' : '危险'}</span>
        </div>
      </div>
    `
    
    if (sensorMarkers[sensor.id]) {
      sensorMarkers[sensor.id].setLatLng(pos)
      sensorMarkers[sensor.id].setIcon(icon)
      sensorMarkers[sensor.id].setPopupContent(popupContent)
    } else {
      const marker = L.marker(pos, { icon })
      
      marker.bindPopup(popupContent, {
        className: 'sensor-popup-wrapper'
      })
      
      marker.addTo(map)
      sensorMarkers[sensor.id] = marker
    }
  }
  
  for (const id in sensorMarkers) {
    if (!props.sensors.find(s => s.id === id)) {
      sensorMarkers[id].remove()
      delete sensorMarkers[id]
    }
  }
}

function updatePersonMarkers() {
  for (const person of props.persons) {
    const [x, y] = person.position
    const pos = [y, x]
    
    const personIconHtml = `
      <div class="person-marker ${person.status}">
        ${person.status === 'alert' ? '!' : 'P'}
      </div>
    `
    
    const icon = L.divIcon({
      html: personIconHtml,
      className: 'person-marker-icon',
      iconSize: [32, 32],
      iconAnchor: [16, 16]
    })
    
    if (personMarkers[person.id]) {
      personMarkers[person.id].setLatLng(pos)
      personMarkers[person.id].setIcon(icon)
    } else {
      const marker = L.marker(pos, { icon })
      
      const popupContent = `
        <div class="sensor-popup">
          <h4>${person.name} - ${person.role}</h4>
          <div class="data-row">
            <span class="label">心率:</span>
            <span class="value">${person.heartRate} bpm</span>
          </div>
          <div class="data-row">
            <span class="label">体温:</span>
            <span class="value">${person.bodyTemp.toFixed(1)} °C</span>
          </div>
          <div class="data-row">
            <span class="label">状态:</span>
            <span class="value" style="color: ${person.status === 'alert' ? '#ff4d4f' : '#52c41a'}">${person.status === 'alert' ? '告警' : '正常'}</span>
          </div>
        </div>
      `
      
      marker.bindPopup(popupContent, {
        className: 'sensor-popup-wrapper'
      })
      
      marker.addTo(map)
      personMarkers[person.id] = marker
    }
  }
  
  for (const id in personMarkers) {
    if (!props.persons.find(p => p.id === id)) {
      personMarkers[id].remove()
      delete personMarkers[id]
    }
  }
}

function updateGasOverlay() {
  if (gasRenderer && props.gasData.length > 0) {
    const bounds = map.getBounds()
    const size = map.getSize()
    
    gasRenderer.render(props.gasData, {
      bounds: {
        minX: bounds.getWest(),
        maxX: bounds.getEast(),
        minY: bounds.getSouth(),
        maxY: bounds.getNorth()
      },
      size: {
        width: size.x,
        height: size.y
      },
      zoom: map.getZoom()
    })
  }
}

watch(() => props.sensors, () => {
  nextTick(() => {
    updateSensorMarkers()
  })
}, { deep: true })

watch(() => props.persons, () => {
  nextTick(() => {
    updatePersonMarkers()
  })
}, { deep: true })

watch(() => props.gasData, () => {
  nextTick(() => {
    updateGasOverlay()
  })
}, { deep: true })

onMounted(() => {
  setTimeout(() => {
    updateSensorMarkers()
    updatePersonMarkers()
  }, 500)
})
</script>

<template>
  <div class="map-container">
    <div ref="mapContainer" class="leaflet-container"></div>
    <canvas ref="canvasOverlay" class="gas-overlay-canvas"></canvas>
  </div>
</template>