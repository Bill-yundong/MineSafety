export class KrigingWorker {
  constructor() {
    this.worker = null
    this.callbacks = new Map()
    this.callbackId = 0
    this.statusCallback = null
    this.initWorker()
  }
  
  initWorker() {
    const workerCode = `
      const VARIOGRAM_MODEL = 'exponential';
      const VARIOGRAM_MAX_DISTANCE = 100;
      const VARIOGRAM_SILL = 1.0;
      const VARIOGRAM_RANGE = 50;
      const VARIOGRAM_NUGGET = 0.1;
      
      function exponentialVariogram(h) {
        if (h === 0) return 0;
        return VARIOGRAM_NUGGET + (VARIOGRAM_SILL - VARIOGRAM_NUGGET) * (1 - Math.exp(-3 * h / VARIOGRAM_RANGE));
      }
      
      function gaussianVariogram(h) {
        if (h === 0) return 0;
        return VARIOGRAM_NUGGET + (VARIOGRAM_SILL - VARIOGRAM_NUGGET) * (1 - Math.exp(-3 * Math.pow(h / VARIOGRAM_RANGE, 2)));
      }
      
      function sphericalVariogram(h) {
        if (h === 0) return 0;
        if (h >= VARIOGRAM_RANGE) return VARIOGRAM_SILL;
        const hr = h / VARIOGRAM_RANGE;
        return VARIOGRAM_NUGGET + (VARIOGRAM_SILL - VARIOGRAM_NUGGET) * (1.5 * hr - 0.5 * Math.pow(hr, 3));
      }
      
      function getVariogram(h) {
        switch (VARIOGRAM_MODEL) {
          case 'gaussian': return gaussianVariogram(h);
          case 'spherical': return sphericalVariogram(h);
          default: return exponentialVariogram(h);
        }
      }
      
      function solveLinearSystem(K, d) {
        const n = K.length;
        const A = K.map(row => [...row]);
        const b = [...d];
        
        for (let i = 0; i < n; i++) {
          let maxRow = i;
          for (let k = i + 1; k < n; k++) {
            if (Math.abs(A[k][i]) > Math.abs(A[maxRow][i])) {
              maxRow = k;
            }
          }
          [A[i], A[maxRow]] = [A[maxRow], A[i]];
          [b[i], b[maxRow]] = [b[maxRow], b[i]];
          
          if (Math.abs(A[i][i]) < 1e-10) continue;
          
          for (let k = i + 1; k < n; k++) {
            const factor = A[k][i] / A[i][i];
            for (let j = i; j < n; j++) {
              A[k][j] -= factor * A[i][j];
            }
            b[k] -= factor * b[i];
          }
        }
        
        const x = new Array(n).fill(0);
        for (let i = n - 1; i >= 0; i--) {
          if (Math.abs(A[i][i]) < 1e-10) {
            x[i] = 0;
            continue;
          }
          x[i] = b[i];
          for (let j = i + 1; j < n; j++) {
            x[i] -= A[i][j] * x[j];
          }
          x[i] /= A[i][i];
        }
        
        return x;
      }
      
      function kriging(points, gridWidth, gridHeight, bounds) {
        const n = points.length;
        if (n === 0) return [];
        
        const K = [];
        for (let i = 0; i < n; i++) {
          K[i] = [];
          for (let j = 0; j < n; j++) {
            const dx = points[i].x - points[j].x;
            const dy = points[i].y - points[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            K[i][j] = getVariogram(dist);
          }
          K[i][n] = 1;
          K[n] = K[n] || [];
          K[n][i] = 1;
        }
        K[n] = K[n] || [];
        K[n][n] = 0;
        
        const result = new Array(gridWidth * gridHeight);
        const stepX = (bounds.maxX - bounds.minX) / (gridWidth - 1);
        const stepY = (bounds.maxY - bounds.minY) / (gridHeight - 1);
        
        for (let gy = 0; gy < gridHeight; gy++) {
          for (let gx = 0; gx < gridWidth; gx++) {
            const x = bounds.minX + gx * stepX;
            const y = bounds.minY + gy * stepY;
            
            const d = [];
            for (let i = 0; i < n; i++) {
              const dx = x - points[i].x;
              const dy = y - points[i].y;
              d[i] = getVariogram(Math.sqrt(dx * dx + dy * dy));
            }
            d[n] = 1;
            
            const k = [];
            for (let i = 0; i < n; i++) {
              k[i] = [];
              for (let j = 0; j < n; j++) {
                k[i][j] = K[i][j];
              }
              k[i][n] = 1;
            }
            k[n] = [];
            for (let j = 0; j < n; j++) {
              k[n][j] = 1;
            }
            k[n][n] = 0;
            
            const extendedD = [...d, 0];
            
            try {
              const weights = solveLinearSystem(k, extendedD);
              
              let estimate = 0;
              for (let i = 0; i < n; i++) {
                estimate += weights[i] * points[i].value;
              }
              
              let nearestDist = Infinity;
              for (let i = 0; i < n; i++) {
                const dx = x - points[i].x;
                const dy = y - points[i].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < nearestDist) nearestDist = dist;
              }
              
              const maxInfluence = 0.8;
              const distanceFactor = Math.max(0, 1 - nearestDist / VARIOGRAM_MAX_DISTANCE);
              
              result[gy * gridWidth + gx] = estimate * maxInfluence * distanceFactor + 
                estimate * (1 - maxInfluence) * (1 - distanceFactor);
              
            } catch (e) {
              let nearestValue = 0;
              let nearestDist = Infinity;
              for (let i = 0; i < n; i++) {
                const dx = x - points[i].x;
                const dy = y - points[i].y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < nearestDist) {
                  nearestDist = dist;
                  nearestValue = points[i].value;
                }
              }
              result[gy * gridWidth + gx] = nearestValue;
            }
          }
        }
        
        return result;
      }
      
      self.onmessage = function(e) {
        const { type, id, data } = e.data;
        
        if (type === 'interpolate') {
          try {
            self.postMessage({ type: 'status', id, status: 'processing' });
            
            const result = kriging(data.points, data.width, data.height, data.bounds);
            
            self.postMessage({ type: 'status', id, status: 'complete' });
            self.postMessage({ type: 'result', id, data: result });
            
          } catch (error) {
            self.postMessage({ type: 'error', id, error: error.message });
          }
        }
      };
    `
    
    const blob = new Blob([workerCode], { type: 'application/javascript' })
    const workerUrl = URL.createObjectURL(blob)
    this.worker = new Worker(workerUrl)
    
    this.worker.onmessage = (e) => {
      const { type, id, data, status, error } = e.data
      
      if (type === 'status' && this.statusCallback) {
        this.statusCallback(status)
      }
      
      if (type === 'result' && this.callbacks.has(id)) {
        const { resolve } = this.callbacks.get(id)
        resolve(data)
        this.callbacks.delete(id)
      }
      
      if (type === 'error' && this.callbacks.has(id)) {
        const { reject } = this.callbacks.get(id)
        reject(new Error(error))
        this.callbacks.delete(id)
      }
    }
    
    this.worker.onerror = (error) => {
      console.error('Worker error:', error)
    }
  }
  
  onStatusChange(callback) {
    this.statusCallback = callback
  }
  
  interpolate(points, width, height, bounds) {
    return new Promise((resolve, reject) => {
      const id = ++this.callbackId
      
      this.callbacks.set(id, { resolve, reject })
      
      this.worker.postMessage({
        type: 'interpolate',
        id,
        data: { points, width, height, bounds }
      })
    })
  }
  
  terminate() {
    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
    this.callbacks.clear()
  }
}