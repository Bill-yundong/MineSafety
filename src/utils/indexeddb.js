export class IndexedDBManager {
  constructor() {
    this.dbName = 'MineSafetyDB'
    this.version = 1
    this.db = null
    this.stores = {
      sensors: 'sensors',
      sensorReadings: 'sensorReadings',
      persons: 'persons',
      personLocations: 'personLocations',
      alerts: 'alerts',
      krigingResults: 'krigingResults'
    }
  }
  
  async init() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.version)
      
      request.onerror = () => {
        console.error('IndexedDB open error:', request.error)
        reject(request.error)
      }
      
      request.onsuccess = () => {
        this.db = request.result
        resolve(this.db)
      }
      
      request.onupgradeneeded = (event) => {
        const db = event.target.result
        
        if (!db.objectStoreNames.contains(this.stores.sensors)) {
          const sensorStore = db.createObjectStore(this.stores.sensors, { keyPath: 'id' })
          sensorStore.createIndex('type', 'type', { unique: false })
          sensorStore.createIndex('tunnel', 'tunnel', { unique: false })
          sensorStore.createIndex('status', 'status', { unique: false })
        }
        
        if (!db.objectStoreNames.contains(this.stores.sensorReadings)) {
          const readingStore = db.createObjectStore(this.stores.sensorReadings, { keyPath: 'id', autoIncrement: true })
          readingStore.createIndex('sensorId', 'sensorId', { unique: false })
          readingStore.createIndex('timestamp', 'timestamp', { unique: false })
          readingStore.createIndex('sensorId_timestamp', ['sensorId', 'timestamp'], { unique: false })
        }
        
        if (!db.objectStoreNames.contains(this.stores.persons)) {
          const personStore = db.createObjectStore(this.stores.persons, { keyPath: 'id' })
          personStore.createIndex('role', 'role', { unique: false })
          personStore.createIndex('status', 'status', { unique: false })
        }
        
        if (!db.objectStoreNames.contains(this.stores.personLocations)) {
          const locationStore = db.createObjectStore(this.stores.personLocations, { keyPath: 'id', autoIncrement: true })
          locationStore.createIndex('personId', 'personId', { unique: false })
          locationStore.createIndex('timestamp', 'timestamp', { unique: false })
          locationStore.createIndex('personId_timestamp', ['personId', 'timestamp'], { unique: false })
        }
        
        if (!db.objectStoreNames.contains(this.stores.alerts)) {
          const alertStore = db.createObjectStore(this.stores.alerts, { keyPath: 'id', autoIncrement: true })
          alertStore.createIndex('type', 'type', { unique: false })
          alertStore.createIndex('severity', 'severity', { unique: false })
          alertStore.createIndex('timestamp', 'timestamp', { unique: false })
          alertStore.createIndex('acknowledged', 'acknowledged', { unique: false })
        }
        
        if (!db.objectStoreNames.contains(this.stores.krigingResults)) {
          const krigingStore = db.createObjectStore(this.stores.krigingResults, { keyPath: 'id', autoIncrement: true })
          krigingStore.createIndex('timestamp', 'timestamp', { unique: false })
          krigingStore.createIndex('bounds', 'bounds', { unique: false })
        }
      }
    })
  }
  
  async saveSensor(sensor) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.sensors], 'readwrite')
      const store = transaction.objectStore(this.stores.sensors)
      const plainSensor = JSON.parse(JSON.stringify(sensor))
      const request = store.put(plainSensor)
      
      request.onsuccess = () => resolve(sensor)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getSensors() {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.sensors], 'readonly')
      const store = transaction.objectStore(this.stores.sensors)
      const request = store.getAll()
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getSensorById(id) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.sensors], 'readonly')
      const store = transaction.objectStore(this.stores.sensors)
      const request = store.get(id)
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async saveSensorReading(reading) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.sensorReadings], 'readwrite')
      const store = transaction.objectStore(this.stores.sensorReadings)
      const plainReading = JSON.parse(JSON.stringify(reading))
      const request = store.put(plainReading)
      
      request.onsuccess = () => resolve(reading)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getSensorReadings(sensorId, startTime, endTime) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.sensorReadings], 'readonly')
      const store = transaction.objectStore(this.stores.sensorReadings)
      const index = store.index('sensorId_timestamp')
      const range = IDBKeyRange.bound(
        [sensorId, startTime],
        [sensorId, endTime]
      )
      const request = index.getAll(range)
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getLatestReadings(sensorId, limit = 100) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.sensorReadings], 'readonly')
      const store = transaction.objectStore(this.stores.sensorReadings)
      const index = store.index('sensorId')
      const request = index.getAll(sensorId)
      
      request.onsuccess = () => {
        const readings = request.result
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, limit)
        resolve(readings)
      }
      request.onerror = () => reject(request.error)
    })
  }
  
  async savePerson(person) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.persons], 'readwrite')
      const store = transaction.objectStore(this.stores.persons)
      const plainPerson = JSON.parse(JSON.stringify(person))
      const request = store.put(plainPerson)
      
      request.onsuccess = () => resolve(person)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getPersons() {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.persons], 'readonly')
      const store = transaction.objectStore(this.stores.persons)
      const request = store.getAll()
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getPersonById(id) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.persons], 'readonly')
      const store = transaction.objectStore(this.stores.persons)
      const request = store.get(id)
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async savePersonLocation(location) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.personLocations], 'readwrite')
      const store = transaction.objectStore(this.stores.personLocations)
      const plainLocation = JSON.parse(JSON.stringify(location))
      const request = store.put(plainLocation)
      
      request.onsuccess = () => resolve(location)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getPersonLocations(personId, startTime, endTime) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.personLocations], 'readonly')
      const store = transaction.objectStore(this.stores.personLocations)
      const index = store.index('personId_timestamp')
      const range = IDBKeyRange.bound(
        [personId, startTime],
        [personId, endTime]
      )
      const request = index.getAll(range)
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async saveAlert(alert) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.alerts], 'readwrite')
      const store = transaction.objectStore(this.stores.alerts)
      const plainAlert = JSON.parse(JSON.stringify(alert))
      const request = store.put(plainAlert)
      
      request.onsuccess = () => resolve(alert)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getAlerts(options = {}) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.alerts], 'readonly')
      const store = transaction.objectStore(this.stores.alerts)
      
      if (options.acknowledged === undefined) {
        const request = store.getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      } else {
        const index = store.index('acknowledged')
        const request = index.getAll(options.acknowledged)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      }
    })
  }
  
  async acknowledgeAlert(alertId) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.alerts], 'readwrite')
      const store = transaction.objectStore(this.stores.alerts)
      const getRequest = store.get(alertId)
      
      getRequest.onsuccess = () => {
        const alert = getRequest.result
        if (alert) {
          alert.acknowledged = true
          alert.acknowledgedAt = Date.now()
          const putRequest = store.put(alert)
          putRequest.onsuccess = () => resolve(alert)
          putRequest.onerror = () => reject(putRequest.error)
        } else {
          reject(new Error('Alert not found'))
        }
      }
      getRequest.onerror = () => reject(getRequest.error)
    })
  }
  
  async saveKrigingResult(result) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.krigingResults], 'readwrite')
      const store = transaction.objectStore(this.stores.krigingResults)
      const plainResult = JSON.parse(JSON.stringify(result))
      const request = store.put(plainResult)
      
      request.onsuccess = () => resolve(result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async getKrigingResults(startTime, endTime) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([this.stores.krigingResults], 'readonly')
      const store = transaction.objectStore(this.stores.krigingResults)
      const index = store.index('timestamp')
      const range = IDBKeyRange.bound(startTime, endTime)
      const request = index.getAll(range)
      
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  
  async clearStore(storeName) {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction([storeName], 'readwrite')
      const store = transaction.objectStore(storeName)
      const request = store.clear()
      
      request.onsuccess = () => resolve()
      request.onerror = () => reject(request.error)
    })
  }
  
  async clearAllData() {
    for (const storeName of Object.values(this.stores)) {
      await this.clearStore(storeName)
    }
  }
  
  async exportData() {
    const data = {}
    for (const [key, storeName] of Object.entries(this.stores)) {
      data[key] = await new Promise((resolve, reject) => {
        const transaction = this.db.transaction([storeName], 'readonly')
        const store = transaction.objectStore(storeName)
        const request = store.getAll()
        
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
    }
    return data
  }
  
  async importData(data) {
    for (const [key, storeData] of Object.entries(data)) {
      const storeName = this.stores[key]
      if (!storeName || !Array.isArray(storeData)) continue
      
      for (const item of storeData) {
        await new Promise((resolve, reject) => {
          const transaction = this.db.transaction([storeName], 'readwrite')
          const store = transaction.objectStore(storeName)
          const request = store.put(item)
          
          request.onsuccess = () => resolve()
          request.onerror = () => reject(request.error)
        })
      }
    }
  }
  
  async getTimeSeriesData(sensorIds, startTime, endTime, interval = 60000) {
    const result = {}
    
    for (const sensorId of sensorIds) {
      const readings = await this.getSensorReadings(sensorId, startTime, endTime)
      
      const aggregated = {}
      for (const reading of readings) {
        const bucket = Math.floor(reading.timestamp / interval) * interval
        if (!aggregated[bucket]) {
          aggregated[bucket] = { sum: 0, count: 0, min: Infinity, max: -Infinity }
        }
        aggregated[bucket].sum += reading.value
        aggregated[bucket].count++
        aggregated[bucket].min = Math.min(aggregated[bucket].min, reading.value)
        aggregated[bucket].max = Math.max(aggregated[bucket].max, reading.value)
      }
      
      result[sensorId] = Object.entries(aggregated).map(([timestamp, stats]) => ({
        timestamp: parseInt(timestamp),
        avg: stats.sum / stats.count,
        min: stats.min,
        max: stats.max
      }))
    }
    
    return result
  }
}