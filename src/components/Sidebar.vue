<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  sensors: {
    type: Array,
    default: () => []
  },
  workerStatus: {
    type: String,
    default: 'idle'
  }
})

const selectedSensorType = ref('all')
const gasSensors = computed(() => props.sensors.filter(s => s.type === '瓦斯'))
const coSensors = computed(() => props.sensors.filter(s => s.type === '一氧化碳'))
const tempSensors = computed(() => props.sensors.filter(s => s.type === '温度'))
const humiditySensors = computed(() => props.sensors.filter(s => s.type === '湿度'))
const windSensors = computed(() => props.sensors.filter(s => s.type === '风速'))
const oxygenSensors = computed(() => props.sensors.filter(s => s.type === '氧气'))

const filteredSensors = computed(() => {
  if (selectedSensorType.value === 'all') return props.sensors
  return props.sensors.filter(s => s.type === selectedSensorType.value)
})

const sensorTypeOptions = [
  { value: 'all', label: '全部' },
  { value: '瓦斯', label: '瓦斯' },
  { value: '一氧化碳', label: '一氧化碳' },
  { value: '温度', label: '温度' },
  { value: '湿度', label: '湿度' },
  { value: '风速', label: '风速' },
  { value: '氧气', label: '氧气' }
]

function getStatusClass(status) {
  return status === 'normal' ? 'normal' : status === 'warning' ? 'warning' : 'danger'
}

function getStatusText(status) {
  return status === 'normal' ? '正常' : status === 'warning' ? '预警' : '危险'
}

function getSensorIcon(type) {
  const icons = {
    '瓦斯': 'G',
    '一氧化碳': 'C',
    '温度': 'T',
    '湿度': 'H',
    '风速': 'W',
    '氧气': 'O'
  }
  return icons[type] || 'S'
}

function formatTime(timestamp) {
  const date = new Date(timestamp)
  return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`
}
</script>

<template>
  <aside class="sidebar">
    <div class="sidebar-section">
      <div class="sidebar-title">
        <span>�</span>
        传感器状态
      </div>
      <div class="sensor-summary">
        <div class="sensor-stat normal">正常: {{ props.sensors.filter(s => s.status === 'normal').length }}</div>
        <div class="sensor-stat warning">预警: {{ props.sensors.filter(s => s.status === 'warning').length }}</div>
        <div class="sensor-stat danger">危险: {{ props.sensors.filter(s => s.status === 'danger').length }}</div>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-title">
        <span>📊</span>
        传感器监控
      </div>
      <div class="sensor-filter">
        <select v-model="selectedSensorType" class="filter-select">
          <option v-for="opt in sensorTypeOptions" :key="opt.value" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>
      </div>
      <div class="sensor-list">
        <div 
          v-for="sensor in filteredSensors" 
          :key="sensor.id" 
          class="sensor-item"
        >
          <div class="sensor-icon" :class="getStatusClass(sensor.status)">
            {{ getSensorIcon(sensor.type) }}
          </div>
          <div class="sensor-info">
            <span class="sensor-name">{{ sensor.id }} - {{ sensor.type }}</span>
            <span class="sensor-location">{{ sensor.tunnel }}</span>
          </div>
          <div class="sensor-data">
            <span class="sensor-value" :class="getStatusClass(sensor.status)">
              {{ sensor.value.toFixed(2) }}
            </span>
            <span class="sensor-unit">{{ sensor.unit }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-title">
        <span>🗺️</span>
        气体浓度图例
      </div>
      <div class="legend-panel">
        <div class="legend-item">
          <div class="legend-color" style="background: rgba(82, 196, 26, 0.6);"></div>
          <span>安全 (&lt;0.5%)</span>
        </div>
        <div class="legend-item">
          <div class="legend-color" style="background: rgba(250, 173, 20, 0.6);"></div>
          <span>预警 (0.5-0.8%)</span>
        </div>
        <div class="legend-item">
          <div class="legend-color" style="background: rgba(255, 77, 79, 0.6);"></div>
          <span>危险 (&gt;0.8%)</span>
        </div>
        <div class="legend-item">
          <div class="legend-color" style="background: rgba(94, 53, 177, 0.8);"></div>
          <span>极度危险 (&gt;1.0%)</span>
        </div>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-title">
        <span>⚙️</span>
        分析引擎状态
      </div>
      <div class="worker-status">
        <div class="status-indicator" :class="workerStatus"></div>
        <div class="status-info">
          <span class="status-label">
            {{ workerStatus === 'processing' ? '克里金插值分析中...' : 
               workerStatus === 'active' ? '引擎运行中' : '待机' }}
          </span>
          <span class="status-detail">Web Worker 异步处理</span>
        </div>
      </div>
    </div>

    <div class="sidebar-section">
      <div class="sidebar-title">
        <span>📈</span>
        实时统计
      </div>
      <div class="stats-panel">
        <div class="stat-row">
          <span class="stat-label">瓦斯传感器</span>
          <span class="stat-value">{{ gasSensors.length }} 个</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">一氧化碳</span>
          <span class="stat-value">{{ coSensors.length }} 个</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">温度传感器</span>
          <span class="stat-value">{{ tempSensors.length }} 个</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">湿度传感器</span>
          <span class="stat-value">{{ humiditySensors.length }} 个</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">风速传感器</span>
          <span class="stat-value">{{ windSensors.length }} 个</span>
        </div>
        <div class="stat-row">
          <span class="stat-label">氧气传感器</span>
          <span class="stat-value">{{ oxygenSensors.length }} 个</span>
        </div>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  width: 320px;
  background: rgba(0, 21, 41, 0.95);
  border-left: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
  overflow-y: auto;
}

.sidebar-section {
  padding: 16px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.sidebar-title {
  font-size: 14px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.85);
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
}

.sensor-summary {
  display: flex;
  gap: 8px;
}

.sensor-stat {
  flex: 1;
  padding: 8px;
  text-align: center;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 500;
}

.sensor-stat.normal {
  background: rgba(82, 196, 26, 0.2);
  color: #52c41a;
}

.sensor-stat.warning {
  background: rgba(250, 173, 20, 0.2);
  color: #faad14;
}

.sensor-stat.danger {
  background: rgba(255, 77, 79, 0.2);
  color: #ff4d4f;
}

.sensor-filter {
  margin-bottom: 12px;
}

.filter-select {
  width: 100%;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  color: rgba(255, 255, 255, 0.85);
  font-size: 13px;
  cursor: pointer;
}

.filter-select:focus {
  outline: none;
  border-color: #1890ff;
}

.sensor-list {
  max-height: 280px;
  overflow-y: auto;
}

.sensor-item {
  padding: 10px 12px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 6px;
  margin-bottom: 8px;
  display: flex;
  align-items: center;
  gap: 10px;
  transition: background 0.2s;
}

.sensor-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

.sensor-icon {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  color: white;
  flex-shrink: 0;
}

.sensor-icon.normal {
  background: #52c41a;
}

.sensor-icon.warning {
  background: #faad14;
}

.sensor-icon.danger {
  background: #ff4d4f;
}

.sensor-info {
  flex: 1;
  min-width: 0;
}

.sensor-name {
  display: block;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sensor-location {
  display: block;
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  margin-top: 2px;
}

.sensor-data {
  text-align: right;
  flex-shrink: 0;
}

.sensor-value {
  display: block;
  font-size: 15px;
  font-weight: 600;
}

.sensor-value.normal {
  color: #52c41a;
}

.sensor-value.warning {
  color: #faad14;
}

.sensor-value.danger {
  color: #ff4d4f;
}

.sensor-unit {
  display: block;
  font-size: 10px;
  color: rgba(255, 255, 255, 0.45);
  margin-top: 1px;
}

.legend-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.7);
}

.legend-color {
  width: 20px;
  height: 12px;
  border-radius: 2px;
}

.worker-status {
  padding: 12px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 12px;
}

.status-indicator {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-indicator.idle {
  background: rgba(255, 255, 255, 0.3);
}

.status-indicator.active {
  background: #52c41a;
  animation: pulse 1.5s infinite;
}

.status-indicator.processing {
  background: #faad14;
  animation: pulse 0.8s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

.status-info {
  display: flex;
  flex-direction: column;
}

.status-label {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
}

.status-detail {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.45);
  margin-top: 2px;
}

.stats-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.stat-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.05);
}

.stat-row:last-child {
  border-bottom: none;
}

.stat-label {
  font-size: 12px;
  color: rgba(255, 255, 255, 0.6);
}

.stat-value {
  font-size: 13px;
  font-weight: 500;
  color: rgba(255, 255, 255, 0.85);
}
</style>