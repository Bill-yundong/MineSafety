export class GasDiffusionRenderer {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.gl = null
    this.useWebGL = false
    this.program = null
    this.texture = null
    this.animationFrame = null
    this.currentData = []
    this.time = 0
    
    this.initWebGL()
  }
  
  initWebGL() {
    try {
      this.gl = this.canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: false,
        antialias: true
      })
      
      if (this.gl) {
        this.useWebGL = true
        this.initShaders()
        this.initTexture()
      }
    } catch (e) {
      console.warn('WebGL not available, falling back to Canvas 2D')
      this.useWebGL = false
    }
  }
  
  initShaders() {
    const gl = this.gl
    
    const vertexShaderSource = `
      attribute vec2 a_position;
      attribute vec2 a_texCoord;
      varying vec2 v_texCoord;
      void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_texCoord = a_texCoord;
      }
    `
    
    const fragmentShaderSource = `
      precision mediump float;
      uniform sampler2D u_texture;
      uniform float u_time;
      uniform vec2 u_resolution;
      varying vec2 v_texCoord;
      
      vec3 gasToColor(float value) {
        if (value < 0.3) {
          return mix(vec3(0.0, 0.0, 0.0), vec3(0.2, 0.8, 0.1), value / 0.3);
        } else if (value < 0.6) {
          return mix(vec3(0.2, 0.8, 0.1), vec3(1.0, 0.8, 0.0), (value - 0.3) / 0.3);
        } else if (value < 1.0) {
          return mix(vec3(1.0, 0.8, 0.0), vec3(1.0, 0.2, 0.0), (value - 0.6) / 0.4);
        } else {
          return mix(vec3(1.0, 0.2, 0.0), vec3(0.5, 0.0, 0.5), min((value - 1.0) / 0.5, 1.0));
        }
      }
      
      void main() {
        vec4 texColor = texture2D(u_texture, v_texCoord);
        float gasValue = texColor.r;
        
        vec3 color = gasToColor(gasValue);
        float alpha = gasValue * 0.7 * (0.8 + 0.2 * sin(u_time * 2.0 + v_texCoord.x * 10.0));
        
        gl_FragColor = vec4(color, alpha);
      }
    `
    
    const vertexShader = this.compileShader(gl.VERTEX_SHADER, vertexShaderSource)
    const fragmentShader = this.compileShader(gl.FRAGMENT_SHADER, fragmentShaderSource)
    
    if (!vertexShader || !fragmentShader) return
    
    this.program = gl.createProgram()
    gl.attachShader(this.program, vertexShader)
    gl.attachShader(this.program, fragmentShader)
    gl.linkProgram(this.program)
    
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) {
      console.error('Program link error:', gl.getProgramInfoLog(this.program))
      return
    }
    
    gl.useProgram(this.program)
    
    const vertices = new Float32Array([
      -1, -1, 0, 0,
       1, -1, 1, 0,
      -1,  1, 0, 1,
       1,  1, 1, 1
    ])
    
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
    
    const positionLoc = gl.getAttribLocation(this.program, 'a_position')
    const texCoordLoc = gl.getAttribLocation(this.program, 'a_texCoord')
    
    gl.enableVertexAttribArray(positionLoc)
    gl.vertexAttribPointer(positionLoc, 2, gl.FLOAT, false, 16, 0)
    
    gl.enableVertexAttribArray(texCoordLoc)
    gl.vertexAttribPointer(texCoordLoc, 2, gl.FLOAT, false, 16, 8)
  }
  
  compileShader(type, source) {
    const gl = this.gl
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('Shader compile error:', gl.getShaderInfoLog(shader))
      gl.deleteShader(shader)
      return null
    }
    
    return shader
  }
  
  initTexture() {
    const gl = this.gl
    this.texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  }
  
  render(gasData, options = {}) {
    if (!this.canvas || !this.ctx) return
    
    this.currentData = gasData
    
    const width = options.size?.width || this.canvas.width
    const height = options.size?.height || this.canvas.height
    
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width
      this.canvas.height = height
      if (this.gl) {
        this.gl.viewport(0, 0, width, height)
      }
    }
    
    if (this.useWebGL) {
      this.renderWebGL(gasData, options)
    } else {
      this.renderCanvas2D(gasData, options)
    }
    
    this.time += 0.016
  }
  
  renderWebGL(gasData, options) {
    const gl = this.gl
    
    if (!gasData || gasData.length === 0) {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      return
    }
    
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    
    const gridSize = Math.sqrt(gasData.length)
    const dataArray = new Float32Array(gridSize * gridSize * 4)
    
    for (let i = 0; i < gasData.length; i++) {
      const value = Math.min(1, Math.max(0, gasData[i] / 1.2))
      const idx = i * 4
      dataArray[idx] = value
      dataArray[idx + 1] = value
      dataArray[idx + 2] = value
      dataArray[idx + 3] = 1
    }
    
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.RGBA, 
      gridSize, gridSize, 0, 
      gl.RGBA, gl.UNSIGNED_BYTE, 
      new Uint8Array(dataArray.buffer)
    )
    
    const timeLoc = gl.getUniformLocation(this.program, 'u_time')
    gl.uniform1f(timeLoc, this.time)
    
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
  
  renderCanvas2D(gasData, options) {
    const ctx = this.ctx
    const width = this.canvas.width
    const height = this.canvas.height
    
    ctx.clearRect(0, 0, width, height)
    
    if (!gasData || gasData.length === 0) return
    
    const gridSize = Math.sqrt(gasData.length)
    const cellWidth = width / gridSize
    const cellHeight = height / gridSize
    
    for (let y = 0; y < gridSize; y++) {
      for (let x = 0; x < gridSize; x++) {
        const idx = y * gridSize + x
        const value = gasData[idx]
        
        if (value <= 0) continue
        
        const normalizedValue = Math.min(1, value / 1.2)
        
        const color = this.getGasColor(normalizedValue)
        
        ctx.fillStyle = `rgba(${color.r}, ${color.g}, ${color.b}, ${normalizedValue * 0.6})`
        ctx.fillRect(x * cellWidth, y * cellHeight, cellWidth + 1, cellHeight + 1)
      }
    }
  }
  
  getGasColor(value) {
    if (value < 0.3) {
      const t = value / 0.3
      return {
        r: Math.round(t * 51),
        g: Math.round(t * 204),
        b: Math.round(t * 26)
      }
    } else if (value < 0.6) {
      const t = (value - 0.3) / 0.3
      return {
        r: Math.round(51 + t * 204),
        g: Math.round(204 - t * 102),
        b: Math.round(26)
      }
    } else if (value < 1.0) {
      const t = (value - 0.6) / 0.4
      return {
        r: Math.round(255),
        g: Math.round(Math.max(0, 102 - t * 51)),
        b: 0
      }
    } else {
      const t = Math.min(1, (value - 1.0) / 0.3)
      return {
        r: Math.round(255 - t * 128),
        g: 0,
        b: Math.round(t * 128)
      }
    }
  }
  
  dispose() {
    if (this.animationFrame) {
      cancelAnimationFrame(this.animationFrame)
    }
    
    if (this.gl) {
      if (this.program) {
        this.gl.deleteProgram(this.program)
      }
      if (this.texture) {
        this.gl.deleteTexture(this.texture)
      }
    }
    
    this.canvas = null
    this.ctx = null
    this.gl = null
    this.program = null
    this.texture = null
  }
}