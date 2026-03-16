import * as THREE from 'three'
import * as CANNON from 'cannon-es'

// 游戏配置
const CONFIG = {
  player: {
    speed: 18,
    sprintSpeed: 28,
    jumpForce: 15,
    gravity: 35,
    height: 2,
    radius: 0.5
  },
  world: {
    size: 250
  },
  combat: {
    attackCooldown: 0.4,
    attackRange: 3,
    attackDamage: 25
  },
  colors: {
    sky: 0x0a0a1f,
    ground: 0x1a1a2e,
    grid: 0x00ffff,
    player: 0x00ffff,
    collectible: 0x00ff88,
    enemy: 0xff3366,
    building: 0x2a2a4a,
    projectile: 0xffff00
  }
}

// 武器系统
interface Weapon {
  name: string
  nameCN: string
  type: 'melee' | 'ranged'
  damage: number
  attackSpeed: number
  range: number
  color: number
  projectileSpeed?: number
  cooldown: number
  lastAttack: number
}

const WEAPONS: Weapon[] = [
  { name: 'laser_sword', nameCN: '激光剑', type: 'melee', damage: 35, attackSpeed: 0.5, range: 4, color: 0xff3366, cooldown: 0.3, lastAttack: 0 },
  { name: 'pistol', nameCN: '手枪', type: 'ranged', damage: 50, attackSpeed: 0.8, range: 50, color: 0xffff00, projectileSpeed: 80, cooldown: 0.5, lastAttack: 0 },
  { name: 'pulse_gun', nameCN: '脉冲枪', type: 'ranged', damage: 25, attackSpeed: 0.15, range: 40, color: 0x00ff88, projectileSpeed: 60, cooldown: 0.1, lastAttack: 0 },
  { name: 'ion_cannon', nameCN: '离子炮', type: 'ranged', damage: 100, attackSpeed: 1.5, range: 60, color: 0x00ffff, projectileSpeed: 100, cooldown: 1.2, lastAttack: 0 }
]

// 技能系统
interface Skill {
  name: string
  nameCN: string
  description: string
  cooldown: number
  duration: number
  lastUsed: number
  icon: string
  active: boolean
}

const SKILLS: Skill[] = [
  { name: 'shield', nameCN: '能量护盾', description: '3秒内减免50%伤害', cooldown: 15, duration: 3, lastUsed: -10, icon: '🛡️', active: false },
  { name: 'time_slow', nameCN: '时间减速', description: '敌人速度降低70%', cooldown: 20, duration: 4, lastUsed: -10, icon: '⏱️', active: false },
  { name: 'lightning', nameCN: '闪电链', description: '释放闪电伤害周围敌人', cooldown: 12, duration: 0, lastUsed: -10, icon: '⚡', active: false },
  { name: 'ultimate', nameCN: '终极爆发', description: '清屏技能，3秒无敌', cooldown: 60, duration: 3, lastUsed: -10, icon: '💥', active: false }
]

// 任务系统
interface Quest {
  id: string
  name: string
  description: string
  type: 'kill' | 'collect' | 'explore' | 'boss'
  target: number
  progress: number
  completed: boolean
  reward: number
  targetType?: string
}

const QUESTS: Quest[] = [
  { id: 'kill_10', name: '初出茅庐', description: '击杀10个敌人', type: 'kill', target: 10, progress: 0, completed: false, reward: 100 },
  { id: 'collect_coins', name: '财富之路', description: '收集10个金币', type: 'collect', target: 10, progress: 0, completed: false, reward: 200, targetType: 'coin' },
  { id: 'collect_crystals', name: '水晶猎人', description: '收集20个水晶', type: 'collect', target: 20, progress: 0, completed: false, reward: 300, targetType: 'crystal' },
  { id: 'kill_boss', name: 'Boss杀手', description: '击败机甲泰坦', type: 'boss', target: 1, progress: 0, completed: false, reward: 1000 }
]

// Boss系统
interface Boss {
  name: string
  type: 'titan' | 'spirit'
  hp: number
  maxHp: number
  mesh: THREE.Group
  phase: number
  attackCooldown: number
  isInvulnerable: boolean
  isEnraged: boolean
}

// 玩家状态
interface PlayerState {
  hp: number
  maxHp: number
  level: number
  exp: number
  expToNext: number
  score: number
  attackCombo: number
  canAttack: boolean
  isSprinting: boolean
  dashCooldown: number
  lastAttackTime: number
}

// 游戏状态
class Game {
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private renderer: THREE.WebGLRenderer
  private world: CANNON.World
  private playerBody!: CANNON.Body
  private playerMesh!: THREE.Group
  private playerState!: PlayerState
  private clock: THREE.Clock
  private keys: Set<string> = new Set()
  private cameraRotation = { x: 0, y: 0 }
  private collectibles: THREE.Mesh[] = []
  private enemies: Enemy[] = []
  private projectiles: Projectile[] = []
  private particles!: THREE.Points
  private collectParticleSystems: { mesh: THREE.Points, velocities: THREE.Vector3[], life: number }[] = []
  private damageNumbers: { element: HTMLElement, position: THREE.Vector3, life: number, velocity: number, isCrit: boolean }[] = []
  private buildings: THREE.Mesh[] = []
  private isGrounded = false
  private attackIndicator!: THREE.Mesh

  // 武器系统
  private currentWeapon: number = 0
  private weaponMeshes: THREE.Group[] = []
  private weaponUI!: HTMLElement

  // 技能系统
  private skills: Skill[] = []
  private skillUI!: HTMLElement

  // 任务系统
  private quests: Quest[] = []
  private questUI!: HTMLElement

  // Boss系统
  private boss: Boss | null = null
  private bossRoom: { x: number, z: number, radius: number } | null = null
  private bossHPBar!: HTMLElement
  private bossNameDisplay!: HTMLElement
  private miniMap!: HTMLElement
  private miniMapCtx!: CanvasRenderingContext2D

  // 敌人击杀计数
  private enemyKillCount: number = 0
  private coinsCollected: number = 0
  private lastHpPercent: number = 100
  private crystalsCollected: number = 0

  // 成就系统
  private achievements: { id: string, nameCN: string, description: string, icon: string, unlocked: boolean }[] = []
  private achievementUI!: HTMLElement
  private bossDefeated: boolean = false
  private achievementCheckTimer: number = 0

  // 暂停系统
  private isPaused: boolean = false
  private pauseMenu!: HTMLElement

  constructor() {
    this.scene = new THREE.Scene()
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 1000)
    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.world = new CANNON.World()
    this.clock = new THREE.Clock()

    // 初始化技能
    this.skills = JSON.parse(JSON.stringify(SKILLS))

    // 初始化任务
    this.quests = JSON.parse(JSON.stringify(QUESTS))

    // 初始化成就
    this.achievements = [
      { id: 'first_blood', nameCN: '初战告捷', description: '击杀第一个敌人', icon: '🗡️', unlocked: false },
      { id: 'killer_10', nameCN: '小小杀手', description: '累计击杀10个敌人', icon: '💀', unlocked: false },
      { id: 'killer_50', nameCN: '杀戮机器', description: '累计击杀50个敌人', icon: '⚔️', unlocked: false },
      { id: 'killer_100', nameCN: '死亡天使', description: '累计击杀100个敌人', icon: '👼', unlocked: false },
      { id: 'rich_10', nameCN: '小有积蓄', description: '收集10个金币', icon: '💰', unlocked: false },
      { id: 'rich_50', nameCN: '腰缠万贯', description: '收集50个金币', icon: '💎', unlocked: false },
      { id: 'crystal_10', nameCN: '水晶新手', description: '收集10个水晶', icon: '🔮', unlocked: false },
      { id: 'crystal_50', nameCN: '水晶大师', description: '收集50个水晶', icon: '🔷', unlocked: false },
      { id: 'boss_killer', nameCN: 'Boss杀手', description: '击败第一个Boss', icon: '👹', unlocked: false },
      { id: 'max_level', nameCN: '满级玩家', description: '达到10级', icon: '⭐', unlocked: false },
      { id: 'survivor', nameCN: '生存专家', description: '单次游戏获得1000分', icon: '🏆', unlocked: false },
      { id: 'explorer', nameCN: '探索者', description: '到达地图边界', icon: '🗺️', unlocked: false }
    ]

    this.init()
  }

  private init(): void {
    this.renderer.setSize(window.innerWidth, window.innerHeight)
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.2
    document.getElementById('app')!.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color(CONFIG.colors.sky)
    this.scene.fog = new THREE.FogExp2(CONFIG.colors.sky, 0.012)

    this.world.gravity.set(0, -CONFIG.player.gravity, 0)
    this.world.broadphase = new CANNON.NaiveBroadphase()

    this.createLights()
    this.createSkybox()
    this.createGround()
    this.createPlayer()
    this.createBuildings()
    this.createEnemies()
    this.createCollectibles()
    this.createAmbientParticles()
    this.createAttackIndicator()

    this.setupControls()
    this.createUI()

    this.animate()
  }

  private createLights(): void {
    const ambient = new THREE.AmbientLight(0x303060, 0.5)
    this.scene.add(ambient)

    const dirLight = new THREE.DirectionalLight(0xffffff, 0.7)
    dirLight.position.set(50, 80, 30)
    dirLight.castShadow = true
    dirLight.shadow.mapSize.width = 2048
    dirLight.shadow.mapSize.height = 2048
    dirLight.shadow.camera.near = 10
    dirLight.shadow.camera.far = 200
    dirLight.shadow.camera.left = -80
    dirLight.shadow.camera.right = 80
    dirLight.shadow.camera.top = 80
    dirLight.shadow.camera.bottom = -80
    this.scene.add(dirLight)

    // 霓虹点光源
    const colors = [0x00ffff, 0xff00ff, 0x00ff88, 0xff3366, 0xffff00]
    for (let i = 0; i < 30; i++) {
      const light = new THREE.PointLight(colors[i % colors.length], 3, 40)
      light.position.set(
        (Math.random() - 0.5) * CONFIG.world.size,
        8 + Math.random() * 15,
        (Math.random() - 0.5) * CONFIG.world.size
      )
      this.scene.add(light)
    }
  }

  private createSkybox(): void {
    const starsGeometry = new THREE.BufferGeometry()
    const starsCount = 4000
    const positions = new Float32Array(starsCount * 3)
    const colors = new Float32Array(starsCount * 3)

    for (let i = 0; i < starsCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 1000
      positions[i * 3 + 1] = Math.random() * 500 + 100
      positions[i * 3 + 2] = (Math.random() - 0.5) * 1000

      const brightness = 0.5 + Math.random() * 0.5
      const colorChoice = Math.random()
      if (colorChoice < 0.7) {
        colors[i * 3] = brightness
        colors[i * 3 + 1] = brightness
        colors[i * 3 + 2] = brightness
      } else if (colorChoice < 0.85) {
        colors[i * 3] = 0.5
        colors[i * 3 + 1] = 0.8
        colors[i * 3 + 2] = 1
      } else {
        colors[i * 3] = 1
        colors[i * 3 + 1] = 0.5
        colors[i * 3 + 2] = 0.8
      }
    }

    starsGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    starsGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const starsMaterial = new THREE.PointsMaterial({
      size: 2,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true
    })
    const stars = new THREE.Points(starsGeometry, starsMaterial)
    this.scene.add(stars)

    const gridHelper = new THREE.GridHelper(250, 100, CONFIG.colors.grid, 0x1a1a3a)
    gridHelper.position.y = 0.01
    this.scene.add(gridHelper)
  }

  private createGround(): void {
    const groundShape = new CANNON.Plane()
    const groundBody = new CANNON.Body({ mass: 0 })
    groundBody.addShape(groundShape)
    groundBody.quaternion.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -Math.PI / 2)
    this.world.addBody(groundBody)

    const groundGeometry = new THREE.PlaneGeometry(CONFIG.world.size, CONFIG.world.size)
    const groundMaterial = new THREE.MeshStandardMaterial({
      color: CONFIG.colors.ground,
      metalness: 0.7,
      roughness: 0.3,
      emissive: 0x050510,
      emissiveIntensity: 0.3
    })
    const ground = new THREE.Mesh(groundGeometry, groundMaterial)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    this.scene.add(ground)

    // 发光条纹
    for (let i = 0; i < 25; i++) {
      const stripeGeometry = new THREE.PlaneGeometry(CONFIG.world.size, 0.4)
      const stripeMaterial = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? CONFIG.colors.grid : (i % 3 === 1 ? 0xff00ff : 0x00ff88),
        transparent: true,
        opacity: 0.4
      })
      const stripe = new THREE.Mesh(stripeGeometry, stripeMaterial)
      stripe.rotation.x = -Math.PI / 2
      stripe.position.y = 0.02
      stripe.position.z = -CONFIG.world.size / 2 + i * (CONFIG.world.size / 25)
      this.scene.add(stripe)
    }
  }

  private createPlayer(): void {
    const playerShape = new CANNON.Sphere(CONFIG.player.radius)
    this.playerBody = new CANNON.Body({
      mass: 1,
      position: new CANNON.Vec3(0, CONFIG.player.height, 0),
      linearDamping: 0.92,
      angularDamping: 0.9
    })
    this.playerBody.addShape(playerShape)
    this.world.addBody(this.playerBody)

    this.playerMesh = new THREE.Group()
    this.playerState = {
      hp: 100,
      maxHp: 100,
      level: 1,
      exp: 0,
      expToNext: 100,
      score: 0,
      attackCombo: 0,
      canAttack: true,
      isSprinting: false,
      dashCooldown: 0,
      lastAttackTime: 0
    }

    // === 精美玩家建模 ===
    // 身体 - 流线型装甲
    const torsoGeometry = new THREE.CylinderGeometry(0.35, 0.5, 1.2, 12)
    const torsoMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1a3a,
      metalness: 0.9,
      roughness: 0.2,
      emissive: CONFIG.colors.player,
      emissiveIntensity: 0.15
    })
    const torso = new THREE.Mesh(torsoGeometry, torsoMaterial)
    torso.position.y = 0.6
    torso.castShadow = true
    this.playerMesh.add(torso)

    // 装甲细节 - 腹部
    const abdomenGeometry = new THREE.BoxGeometry(0.5, 0.3, 0.35)
    const abdomenMaterial = new THREE.MeshStandardMaterial({
      color: 0x2a2a5a,
      metalness: 0.9,
      roughness: 0.3
    })
    const abdomen = new THREE.Mesh(abdomenGeometry, abdomenMaterial)
    abdomen.position.set(0, 0.2, 0.15)
    abdomen.castShadow = true
    this.playerMesh.add(abdomen)

    // 胸部核心发光 - 更大更亮
    const coreGeometry = new THREE.OctahedronGeometry(0.18, 1)
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: CONFIG.colors.player,
      transparent: true,
      opacity: 0.95
    })
    const core = new THREE.Mesh(coreGeometry, coreMaterial)
    core.position.set(0, 0.85, 0.28)
    core.name = 'core'
    // 核心光晕
    const coreGlow = new THREE.PointLight(CONFIG.colors.player, 2, 5)
    coreGlow.position.copy(core.position)
    this.playerMesh.add(coreGlow)
    this.playerMesh.add(core)

    // 能量管道
    const pipeMaterial = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 0.8,
      metalness: 1,
      roughness: 0.2
    })
    const leftPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), pipeMaterial)
    leftPipe.position.set(-0.2, 0.7, 0.25)
    leftPipe.rotation.z = 0.2
    this.playerMesh.add(leftPipe)
    const rightPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.8, 8), pipeMaterial)
    rightPipe.position.set(0.2, 0.7, 0.25)
    rightPipe.rotation.z = -0.2
    this.playerMesh.add(rightPipe)

    // 头部 - 更复杂
    const headGeometry = new THREE.SphereGeometry(0.32, 16, 16)
    const headMaterial = new THREE.MeshStandardMaterial({
      color: 0x2a2a4a,
      metalness: 0.9,
      roughness: 0.1,
      emissive: 0x00aaff,
      emissiveIntensity: 0.2
    })
    const head = new THREE.Mesh(headGeometry, headMaterial)
    head.position.y = 1.5
    head.castShadow = true
    this.playerMesh.add(head)

    // 头盔顶部
    const helmetTopGeometry = new THREE.SphereGeometry(0.28, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)
    const helmetTopMaterial = new THREE.MeshStandardMaterial({
      color: 0x3a3a6a,
      metalness: 0.95,
      roughness: 0.1
    })
    const helmetTop = new THREE.Mesh(helmetTopGeometry, helmetTopMaterial)
    helmetTop.position.y = 1.72
    helmetTop.castShadow = true
    this.playerMesh.add(helmetTop)

    // 头盔面罩 - 全息风格
    const visorGeometry = new THREE.SphereGeometry(0.3, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2)
    const visorMaterial = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      metalness: 1,
      roughness: 0,
      emissive: 0x00ffff,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.6
    })
    const visor = new THREE.Mesh(visorGeometry, visorMaterial)
    visor.position.set(0, 1.52, 0.12)
    visor.rotation.x = Math.PI / 2
    visor.scale.set(1, 0.6, 1.2)
    this.playerMesh.add(visor)

    // 眼睛发光 - 更亮
    const eyeGeometry = new THREE.SphereGeometry(0.05, 8, 8)
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x00ffff })
    const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
    leftEye.position.set(-0.1, 1.55, 0.25)
    this.playerMesh.add(leftEye)
    const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
    rightEye.position.set(0.1, 1.55, 0.25)
    this.playerMesh.add(rightEye)

    // 肩膀装甲 - 更复杂
    const shoulderGeometry = new THREE.DodecahedronGeometry(0.22, 0)
    const shoulderMaterial = new THREE.MeshStandardMaterial({
      color: 0x3a3a5a,
      metalness: 0.9,
      roughness: 0.2,
      emissive: CONFIG.colors.player,
      emissiveIntensity: 0.15
    })
    const leftShoulder = new THREE.Mesh(shoulderGeometry, shoulderMaterial)
    leftShoulder.position.set(-0.5, 1.15, 0)
    leftShoulder.scale.set(1, 0.7, 1)
    leftShoulder.rotation.z = 0.2
    leftShoulder.castShadow = true
    this.playerMesh.add(leftShoulder)
    const rightShoulder = new THREE.Mesh(shoulderGeometry, shoulderMaterial)
    rightShoulder.position.set(0.5, 1.15, 0)
    rightShoulder.scale.set(1, 0.7, 1)
    rightShoulder.rotation.z = -0.2
    rightShoulder.castShadow = true
    this.playerMesh.add(rightShoulder)

    // 肩部能量尖刺
    const spikeGeometry = new THREE.ConeGeometry(0.08, 0.25, 6)
    const spikeMaterial = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 0.5,
      metalness: 0.9,
      roughness: 0.1
    })
    const leftSpike = new THREE.Mesh(spikeGeometry, spikeMaterial)
    leftSpike.position.set(-0.5, 1.35, 0)
    leftSpike.rotation.z = 0.3
    this.playerMesh.add(leftSpike)
    const rightSpike = new THREE.Mesh(spikeGeometry, spikeMaterial)
    rightSpike.position.set(0.5, 1.35, 0)
    rightSpike.rotation.z = -0.3
    this.playerMesh.add(rightSpike)

    // 手臂 - 更复杂
    const armMaterial = new THREE.MeshStandardMaterial({
      color: 0x2a2a4a,
      metalness: 0.8,
      roughness: 0.3
    })
    // 上臂
    const upperArmGeometry = new THREE.CylinderGeometry(0.1, 0.12, 0.35, 8)
    const leftUpperArm = new THREE.Mesh(upperArmGeometry, armMaterial)
    leftUpperArm.position.set(-0.52, 0.85, 0)
    leftUpperArm.rotation.z = 0.3
    leftUpperArm.castShadow = true
    this.playerMesh.add(leftUpperArm)
    const rightUpperArm = new THREE.Mesh(upperArmGeometry, armMaterial)
    rightUpperArm.position.set(0.52, 0.85, 0)
    rightUpperArm.rotation.z = -0.3
    rightUpperArm.castShadow = true
    this.playerMesh.add(rightUpperArm)

    // 前臂
    const forearmGeometry = new THREE.CylinderGeometry(0.08, 0.1, 0.4, 8)
    const leftForearm = new THREE.Mesh(forearmGeometry, armMaterial)
    leftForearm.position.set(-0.55, 0.5, 0.1)
    leftForearm.rotation.z = 0.4
    leftForearm.rotation.x = 0.3
    leftForearm.castShadow = true
    this.playerMesh.add(leftForearm)
    const rightForearm = new THREE.Mesh(forearmGeometry, armMaterial)
    rightForearm.position.set(0.55, 0.5, 0.1)
    rightForearm.rotation.z = -0.4
    rightForearm.rotation.x = 0.3
    rightForearm.castShadow = true
    this.playerMesh.add(rightForearm)

    // 手掌
    const handGeometry = new THREE.SphereGeometry(0.1, 8, 8)
    const handMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1a3a,
      metalness: 0.9,
      roughness: 0.2
    })
    const leftHand = new THREE.Mesh(handGeometry, handMaterial)
    leftHand.position.set(-0.58, 0.28, 0.15)
    leftHand.name = 'leftHand'
    this.playerMesh.add(leftHand)
    const rightHand = new THREE.Mesh(handGeometry, handMaterial)
    rightHand.position.set(0.58, 0.28, 0.15)
    rightHand.name = 'rightHand'
    this.playerMesh.add(rightHand)

    // 腿部 - 更复杂
    const legMaterial = new THREE.MeshStandardMaterial({
      color: 0x1a1a3a,
      metalness: 0.8,
      roughness: 0.3,
      emissive: 0x001122,
      emissiveIntensity: 0.1
    })
    // 大腿
    const thighGeometry = new THREE.CylinderGeometry(0.12, 0.15, 0.45, 8)
    const leftThigh = new THREE.Mesh(thighGeometry, legMaterial)
    leftThigh.position.set(-0.22, -0.1, 0)
    leftThigh.castShadow = true
    this.playerMesh.add(leftThigh)
    const rightThigh = new THREE.Mesh(thighGeometry, legMaterial)
    rightThigh.position.set(0.22, -0.1, 0)
    rightThigh.castShadow = true
    this.playerMesh.add(rightThigh)

    // 小腿
    const shinGeometry = new THREE.CylinderGeometry(0.08, 0.12, 0.5, 8)
    const leftShin = new THREE.Mesh(shinGeometry, legMaterial)
    leftShin.position.set(-0.22, -0.55, 0)
    leftShin.castShadow = true
    this.playerMesh.add(leftShin)
    const rightShin = new THREE.Mesh(shinGeometry, legMaterial)
    rightShin.position.set(0.22, -0.55, 0)
    rightShin.castShadow = true
    this.playerMesh.add(rightShin)

    // 膝盖装甲
    const kneeGeometry = new THREE.SphereGeometry(0.1, 8, 8)
    const kneeMaterial = new THREE.MeshStandardMaterial({
      color: 0x3a3a5a,
      metalness: 0.9,
      roughness: 0.2
    })
    const leftKnee = new THREE.Mesh(kneeGeometry, kneeMaterial)
    leftKnee.position.set(-0.22, -0.32, 0.08)
    this.playerMesh.add(leftKnee)
    const rightKnee = new THREE.Mesh(kneeGeometry, kneeMaterial)
    rightKnee.position.set(0.22, -0.32, 0.08)
    this.playerMesh.add(rightKnee)

    // 脚部
    const footGeometry = new THREE.BoxGeometry(0.15, 0.08, 0.25)
    const leftFoot = new THREE.Mesh(footGeometry, legMaterial)
    leftFoot.position.set(-0.22, -0.85, 0.05)
    leftFoot.castShadow = true
    this.playerMesh.add(leftFoot)
    const rightFoot = new THREE.Mesh(footGeometry, legMaterial)
    rightFoot.position.set(0.22, -0.85, 0.05)
    rightFoot.castShadow = true
    this.playerMesh.add(rightFoot)

    // 能量翅膀 - 更大更复杂
    const wingGroup = new THREE.Group()
    // 翅膀骨架
    const wingFrameMaterial = new THREE.MeshStandardMaterial({
      color: 0x4a4a7a,
      metalness: 0.9,
      roughness: 0.2,
      emissive: CONFIG.colors.player,
      emissiveIntensity: 0.3
    })
    // 翅膀薄膜
    const wingMaterial = new THREE.MeshBasicMaterial({
      color: CONFIG.colors.player,
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide
    })

    // 左翅膀
    const leftWingShape = new THREE.Shape()
    leftWingShape.moveTo(0, 0)
    leftWingShape.quadraticCurveTo(0.3, 0.2, 0.5, 0.6)
    leftWingShape.quadraticCurveTo(0.8, 1.0, 1.0, 1.2)
    leftWingShape.quadraticCurveTo(0.7, 0.8, 0.3, 0.4)
    leftWingShape.lineTo(0, 0.1)

    const leftWingMesh = new THREE.Mesh(new THREE.ShapeGeometry(leftWingShape), wingMaterial)
    leftWingMesh.position.set(-0.35, 0.7, -0.15)
    leftWingMesh.rotation.y = -0.4
    leftWingMesh.name = 'leftWing'
    wingGroup.add(leftWingMesh)

    // 翅膀骨架
    const leftWingFrame = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.35, 0.7, -0.15),
          new THREE.Vector3(-0.6, 1.0, -0.15),
          new THREE.Vector3(-1.0, 1.4, -0.15)
        ]), 20, 0.02, 8, false
      ), wingFrameMaterial
    )
    wingGroup.add(leftWingFrame)

    // 右翅膀
    const rightWingMesh = new THREE.Mesh(new THREE.ShapeGeometry(leftWingShape), wingMaterial)
    rightWingMesh.position.set(0.35, 0.7, -0.15)
    rightWingMesh.rotation.y = 0.4
    rightWingMesh.scale.x = -1
    rightWingMesh.name = 'rightWing'
    wingGroup.add(rightWingMesh)

    const rightWingFrame = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.35, 0.7, -0.15),
          new THREE.Vector3(0.6, 1.0, -0.15),
          new THREE.Vector3(1.0, 1.4, -0.15)
        ]), 20, 0.02, 8, false
      ), wingFrameMaterial
    )
    wingGroup.add(rightWingFrame)

    this.playerMesh.add(wingGroup)

    // 脚部推进器 - 更复杂
    const thrusterMaterial = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 1,
      transparent: true,
      opacity: 0.9
    })
    const thrusterBaseMaterial = new THREE.MeshStandardMaterial({
      color: 0x2a2a4a,
      metalness: 0.9,
      roughness: 0.2
    })

    // 左推进器
    const leftThrusterBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.15, 8), thrusterBaseMaterial)
    leftThrusterBase.position.set(-0.22, -0.92, 0)
    this.playerMesh.add(leftThrusterBase)
    const leftThruster = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 8), thrusterMaterial)
    leftThruster.position.set(-0.22, -1.05, 0)
    leftThruster.rotation.x = Math.PI
    leftThruster.name = 'leftThruster'
    this.playerMesh.add(leftThruster)
    const leftThrusterGlow = new THREE.PointLight(0x00ffff, 1, 3)
    leftThrusterGlow.position.set(-0.22, -1.15, 0)
    this.playerMesh.add(leftThrusterGlow)

    // 右推进器
    const rightThrusterBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.15, 8), thrusterBaseMaterial)
    rightThrusterBase.position.set(0.22, -0.92, 0)
    this.playerMesh.add(rightThrusterBase)
    const rightThruster = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.25, 8), thrusterMaterial)
    rightThruster.position.set(0.22, -1.05, 0)
    rightThruster.rotation.x = Math.PI
    rightThruster.name = 'rightThruster'
    this.playerMesh.add(rightThruster)
    const rightThrusterGlow = new THREE.PointLight(0x00ffff, 1, 3)
    rightThrusterGlow.position.set(0.22, -1.15, 0)
    this.playerMesh.add(rightThrusterGlow)

    this.scene.add(this.playerMesh)
    this.camera.position.set(0, 4, 12)

    // 创建武器模型
    this.createWeaponMeshes()
  }

  private createWeaponMeshes(): void {
    // 激光剑
    const swordGroup = new THREE.Group()
    const swordHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.9, roughness: 0.3 })
    )
    swordHandle.position.y = -0.15
    swordGroup.add(swordHandle)
    const swordBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 1.2, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xff3366, transparent: true, opacity: 0.9 })
    )
    swordBlade.position.y = 0.5
    swordGroup.add(swordBlade)
    const swordGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 1.3, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xff3366, transparent: true, opacity: 0.3 })
    )
    swordGlow.position.y = 0.5
    swordGroup.add(swordGlow)
    swordGroup.position.set(0.6, 0.5, 0.3)
    swordGroup.rotation.z = -0.3
    swordGroup.rotation.x = 0.2
    swordGroup.visible = true
    this.weaponMeshes.push(swordGroup)
    this.playerMesh.add(swordGroup)

    // 手枪
    const pistolGroup = new THREE.Group()
    const pistolBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.2, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.9, roughness: 0.2 })
    )
    pistolBody.position.y = -0.1
    pistolGroup.add(pistolBody)
    const pistolBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.25, 8),
      new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.9, roughness: 0.2 })
    )
    pistolBarrel.rotation.x = Math.PI / 2
    pistolBarrel.position.set(0, 0, 0.18)
    pistolGroup.add(pistolBarrel)
    const pistolGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffff00 })
    )
    pistolGlow.position.set(0, 0, 0.3)
    pistolGroup.add(pistolGlow)
    pistolGroup.position.set(0.55, 0.45, 0.35)
    pistolGroup.rotation.z = -0.2
    pistolGroup.visible = false
    this.weaponMeshes.push(pistolGroup)
    this.playerMesh.add(pistolGroup)

    // 脉冲枪
    const pulseGroup = new THREE.Group()
    const pulseBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.15, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x2a4a2a, metalness: 0.8, roughness: 0.3 })
    )
    pulseGroup.add(pulseBody)
    const pulseBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.05, 0.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.9, roughness: 0.2 })
    )
    pulseBarrel.rotation.x = Math.PI / 2
    pulseBarrel.position.set(0, 0, 0.35)
    pulseGroup.add(pulseBarrel)
    const pulseGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x00ff88 })
    )
    pulseGlow.position.set(0, 0, 0.5)
    pulseGroup.add(pulseGlow)
    pulseGroup.position.set(0.55, 0.45, 0.35)
    pulseGroup.rotation.z = -0.2
    pulseGroup.visible = false
    this.weaponMeshes.push(pulseGroup)
    this.playerMesh.add(pulseGroup)

    // 离子炮
    const ionGroup = new THREE.Group()
    const ionBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.25, 0.5),
      new THREE.MeshStandardMaterial({ color: 0x3a3a5a, metalness: 0.9, roughness: 0.2, emissive: 0x00ffff, emissiveIntensity: 0.3 })
    )
    ionGroup.add(ionBody)
    const ionBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.08, 0.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x444466, metalness: 0.9, roughness: 0.1 })
    )
    ionBarrel.rotation.x = Math.PI / 2
    ionBarrel.position.set(0, 0, 0.45)
    ionGroup.add(ionBarrel)
    const ionCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x00ffff })
    )
    ionCore.position.set(0, 0, 0.55)
    ionGroup.add(ionCore)
    const ionRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.02, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.7 })
    )
    ionRing.position.set(0, 0, 0.6)
    ionGroup.add(ionRing)
    ionGroup.position.set(0.55, 0.45, 0.35)
    ionGroup.rotation.z = -0.2
    ionGroup.visible = false
    this.weaponMeshes.push(ionGroup)
    this.playerMesh.add(ionGroup)
  }

  private switchWeapon(index: number): void {
    if (index < 0 || index >= WEAPONS.length) return
    this.currentWeapon = index
    for (let i = 0; i < this.weaponMeshes.length; i++) {
      this.weaponMeshes[i].visible = (i === index)
    }
    this.updateWeaponUI()
    // 武器切换提示
    this.showWeaponSwitchHint(WEAPONS[index])
  }

  private showWeaponSwitchHint(weapon: Weapon): void {
    const hint = document.createElement('div')
    hint.style.cssText = `
      position: absolute;
      top: 45%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: #00ffff;
      font-size: 24px;
      font-weight: bold;
      font-family: 'Orbitron', sans-serif;
      text-shadow: 0 0 10px ${'#' + weapon.color.toString(16).padStart(6, '0')};
      opacity: 0;
      transition: opacity 0.2s;
      pointer-events: none;
    `
    hint.textContent = weapon.nameCN
    document.getElementById('game-ui')?.appendChild(hint)

    setTimeout(() => {
      hint.style.opacity = '1'
    }, 10)
    setTimeout(() => {
      hint.style.opacity = '0'
      setTimeout(() => hint.remove(), 200)
    }, 800)
  }

  private showCollectHint(text: string, color: string): void {
    const hint = document.createElement('div')
    hint.style.cssText = `
      position: absolute;
      top: 55%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: ${color};
      font-size: 28px;
      font-weight: bold;
      font-family: 'Orbitron', sans-serif;
      text-shadow: 0 0 15px ${color};
      opacity: 0;
      pointer-events: none;
      transition: all 0.5s ease-out;
    `
    hint.textContent = text
    document.getElementById('game-ui')?.appendChild(hint)

    requestAnimationFrame(() => {
      hint.style.opacity = '1'
      hint.style.transform = 'translate(-50%, -80%)'
    })
    setTimeout(() => {
      hint.style.opacity = '0'
      setTimeout(() => hint.remove(), 500)
    }, 600)
  }

  private fireProjectile(): void {
    const weapon = WEAPONS[this.currentWeapon]
    if (weapon.type !== 'ranged') return

    const now = Date.now() / 1000
    if (now - weapon.lastAttack < weapon.cooldown) return
    weapon.lastAttack = now

    const cameraDirection = new THREE.Vector3()
    this.camera.getWorldDirection(cameraDirection)

    const projectileGeometry = new THREE.SphereGeometry(0.15, 8, 8)
    const projectileMaterial = new THREE.MeshBasicMaterial({ color: weapon.color })
    const projectileMesh = new THREE.Mesh(projectileGeometry, projectileMaterial)

    const startPos = this.playerMesh.position.clone()
    startPos.y += 1.2
    startPos.add(cameraDirection.clone().multiplyScalar(1))
    projectileMesh.position.copy(startPos)

    const projectile: Projectile = {
      mesh: projectileMesh,
      velocity: cameraDirection.multiplyScalar(weapon.projectileSpeed || 50),
      life: 3
    }

    // 添加拖尾效果
    const trailGeometry = new THREE.CylinderGeometry(0.02, 0.08, 0.5, 8)
    const trailMaterial = new THREE.MeshBasicMaterial({ color: weapon.color, transparent: true, opacity: 0.5 })
    const trail = new THREE.Mesh(trailGeometry, trailMaterial)
    trail.rotation.x = Math.PI / 2
    trail.position.z = 0.3
    projectileMesh.add(trail)

    this.projectiles.push(projectile)
    this.scene.add(projectileMesh)

    // 射击特效
    this.createMuzzleEffect(startPos, cameraDirection, weapon.color)
  }

  private createMuzzleEffect(position: THREE.Vector3, direction: THREE.Vector3, color: number): void {
    const count = 8
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x
      positions[i * 3 + 1] = position.y
      positions[i * 3 + 2] = position.z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: color,
      size: 0.3,
      transparent: true,
      opacity: 1
    })

    const points = new THREE.Points(geometry, material)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i++) {
      velocities.push(new THREE.Vector3(
        direction.x * 20 + (Math.random() - 0.5) * 10,
        direction.y * 20 + (Math.random() - 0.5) * 10,
        direction.z * 20 + (Math.random() - 0.5) * 10
      ))
    }

    this.scene.add(points)
    this.collectParticleSystems.push({ mesh: points, velocities, life: 0.3 })
  }

  private updateProjectiles(delta: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i]
      proj.mesh.position.add(proj.velocity.clone().multiplyScalar(delta))
      proj.life -= delta

      // 检测与Boss碰撞
      if (this.boss) {
        const dist = proj.mesh.position.distanceTo(this.boss.mesh.position)
        if (dist < 3) {
          const damage = WEAPONS[this.currentWeapon].damage
          const isCrit = Math.random() < 0.2
          const finalDamage = isCrit ? damage * 1.5 : damage
          this.damageBoss(finalDamage)
          this.createHitEffect(this.boss.mesh.position.clone())
          this.createDamageNumber(this.boss.mesh.position.clone().add(new THREE.Vector3(0, 3, 0)), finalDamage, isCrit)

          this.scene.remove(proj.mesh)
          proj.mesh.geometry.dispose()
          ;(proj.mesh.material as THREE.Material).dispose()
          this.projectiles.splice(i, 1)
          continue
        }
      }

      // 检测与敌人碰撞
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const enemy = this.enemies[j]
        const dist = proj.mesh.position.distanceTo(enemy.mesh.position)
        if (dist < 1.5) {
          const damage = WEAPONS[this.currentWeapon].damage
          const isCrit = Math.random() < 0.2
          const finalDamage = isCrit ? damage * 1.5 : damage
          enemy.hp -= finalDamage
          this.createHitEffect(enemy.mesh.position.clone())
          this.createDamageNumber(enemy.mesh.position.clone().add(new THREE.Vector3(0, 1.5, 0)), finalDamage, isCrit)

          // 击退效果
          const dir = new THREE.Vector3()
          dir.subVectors(enemy.mesh.position, this.playerMesh.position).normalize()
          enemy.mesh.position.add(dir.multiplyScalar(2))

          if (enemy.hp <= 0) {
            this.enemyDefeated(j)
          }

          this.scene.remove(proj.mesh)
          proj.mesh.geometry.dispose()
          ;(proj.mesh.material as THREE.Material).dispose()
          this.projectiles.splice(i, 1)
          break
        }
      }

      if (proj.life <= 0) {
        this.scene.remove(proj.mesh)
        proj.mesh.geometry.dispose()
        ;(proj.mesh.material as THREE.Material).dispose()
        this.projectiles.splice(i, 1)
      }
    }
  }

  // 技能系统
  private useSkill(index: number): void {
    if (index < 0 || index >= SKILLS.length) return

    const skill = SKILLS[index]
    const now = Date.now() / 1000

    if (now - skill.lastUsed < skill.cooldown) return

    skill.lastUsed = now

    switch (skill.name) {
      case 'shield':
        this.activateShield(skill.duration)
        break
      case 'time_slow':
        this.activateTimeSlow(skill.duration)
        break
      case 'lightning':
        this.activateLightning()
        break
      case 'ultimate':
        this.activateUltimate()
        break
    }

    this.updateSkillUI()
  }

  private activateShield(duration: number): void {
    const skill = SKILLS[0]
    skill.active = true

    // 创建护盾效果
    const shieldGeometry = new THREE.SphereGeometry(2, 32, 32)
    const shieldMaterial = new THREE.MeshBasicMaterial({
      color: 0x00ffff,
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide
    })
    const shield = new THREE.Mesh(shieldGeometry, shieldMaterial)
    shield.name = 'shield'
    this.playerMesh.add(shield)

    setTimeout(() => {
      this.playerMesh.remove(shield)
      shield.geometry.dispose()
      shieldMaterial.dispose()
      skill.active = false
    }, duration * 1000)

    this.showSkillMessage('能量护盾已激活!')
  }

  private activateTimeSlow(duration: number): void {
    const skill = SKILLS[1]
    skill.active = true

    // 减慢敌人速度
    for (const enemy of this.enemies) {
      enemy.speed *= 0.3
    }

    // 时间减速视觉特效
    this.scene.fog = new THREE.FogExp2(0x000033, 0.02)

    setTimeout(() => {
      for (const enemy of this.enemies) {
        enemy.speed *= 3.33 // 恢复速度
      }
      this.scene.fog = null
      skill.active = false
    }, duration * 1000)

    this.showSkillMessage('时间减速已激活!')
  }

  private activateLightning(): void {
    const skill = SKILLS[2]

    // 闪电链攻击周围所有敌人
    const playerPos = this.playerMesh.position
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i]
      const dist = playerPos.distanceTo(enemy.mesh.position)
      if (dist < 15) {
        enemy.hp -= 80

        // 闪电特效
        this.createLightningEffect(enemy.mesh.position.clone())

        // 击退
        const dir = new THREE.Vector3()
        dir.subVectors(enemy.mesh.position, playerPos).normalize()
        enemy.mesh.position.add(dir.multiplyScalar(3))

        if (enemy.hp <= 0) {
          this.enemyDefeated(i)
        }
      }
    }

    this.showSkillMessage('闪电链释放!')
  }

  private createLightningEffect(targetPos: THREE.Vector3): void {
    const startPos = this.playerMesh.position.clone()
    startPos.y += 1.5

    const points: THREE.Vector3[] = []
    const segments = 10

    for (let i = 0; i <= segments; i++) {
      const t = i / segments
      const pos = new THREE.Vector3().lerpVectors(startPos, targetPos, t)
      pos.x += (Math.random() - 0.5) * 2
      pos.y += (Math.random() - 0.5) * 2
      pos.z += (Math.random() - 0.5) * 2
      points.push(pos)
    }

    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    const material = new THREE.LineBasicMaterial({
      color: 0x00ffff,
      linewidth: 3
    })
    const lightning = new THREE.Line(geometry, material)
    this.scene.add(lightning)

    setTimeout(() => {
      this.scene.remove(lightning)
      geometry.dispose()
      material.dispose()
    }, 200)
  }

  private activateUltimate(): void {
    const skill = SKILLS[3]
    skill.active = true

    // 无敌状态
    const invulnerableMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3, 32, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffd700,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide
      })
    )
    invulnerableMesh.name = 'ultimateShield'
    this.playerMesh.add(invulnerableMesh)

    // 清屏 - 杀死周围所有敌人
    const playerPos = this.playerMesh.position
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i]
      const dist = playerPos.distanceTo(enemy.mesh.position)
      if (dist < 30) {
        // 创建爆炸特效
        this.createUltimateExplosion(enemy.mesh.position.clone())
        this.scene.remove(enemy.mesh)
        this.enemies.splice(i, 1)
        this.playerState.score += 50
        this.playerState.exp += 30
      }
    }

    setTimeout(() => {
      this.playerMesh.remove(invulnerableMesh)
      invulnerableMesh.geometry.dispose()
      ;(invulnerableMesh.material as THREE.Material).dispose()
      skill.active = false
    }, 3000)

    this.showSkillMessage('终极爆发!!!')
  }

  private createUltimateExplosion(position: THREE.Vector3): void {
    const count = 30
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x
      positions[i * 3 + 1] = position.y
      positions[i * 3 + 2] = position.z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: 0xffd700,
      size: 0.8,
      transparent: true,
      opacity: 1
    })

    const points = new THREE.Points(geometry, material)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i++) {
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 30,
        (Math.random() - 0.5) * 30
      ))
    }

    this.scene.add(points)
    this.collectParticleSystems.push({ mesh: points, velocities, life: 1.5 })
  }

  private showSkillMessage(text: string): void {
    const msg = document.createElement('div')
    msg.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: #00ffff;
      font-size: 32px;
      font-weight: bold;
      text-shadow: 0 0 20px #00ffff;
      animation: skillMessage 1.5s ease-out forwards;
      pointer-events: none;
    `
    msg.textContent = text
    document.body.appendChild(msg)

    setTimeout(() => msg.remove(), 1500)
  }

  private updateSkills(delta: number): void {
    this.updateSkillUI()
  }

  private createAttackIndicator(): void {
    const ringGeometry = new THREE.RingGeometry(0.8, 1.2, 32)
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: CONFIG.colors.player,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide
    })
    this.attackIndicator = new THREE.Mesh(ringGeometry, ringMaterial)
    this.attackIndicator.rotation.x = -Math.PI / 2
    this.attackIndicator.position.y = 0.1
    this.scene.add(this.attackIndicator)
  }

  private createBuildings(): void {
    for (let i = 0; i < 50; i++) {
      const width = 4 + Math.random() * 10
      const height = 15 + Math.random() * 50
      const depth = 4 + Math.random() * 10

      const buildingGeometry = new THREE.BoxGeometry(width, height, depth)
      const buildingMaterial = new THREE.MeshStandardMaterial({
        color: CONFIG.colors.building,
        metalness: 0.85,
        roughness: 0.25,
        emissive: Math.random() > 0.5 ? 0x00ffff : 0xff00ff,
        emissiveIntensity: Math.random() * 0.15
      })

      const building = new THREE.Mesh(buildingGeometry, buildingMaterial)

      let x: number, z: number
      do {
        x = (Math.random() - 0.5) * CONFIG.world.size * 0.85
        z = (Math.random() - 0.5) * CONFIG.world.size * 0.85
      } while (Math.abs(x) < 20 && Math.abs(z) < 20)

      building.position.set(x, height / 2, z)
      building.castShadow = true
      building.receiveShadow = true

      // 霓虹边框
      const edgeGeometry = new THREE.EdgesGeometry(buildingGeometry)
      const edgeColors = [CONFIG.colors.grid, 0xff00ff, 0x00ff88, 0xffff00]
      const edgeMaterial = new THREE.LineBasicMaterial({
        color: edgeColors[Math.floor(Math.random() * edgeColors.length)]
      })
      const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial)
      building.add(edges)

      // 窗户
      const windowRows = Math.floor(height / 4)
      const windowCols = Math.floor(width / 2)
      for (let row = 0; row < windowRows; row++) {
        for (let col = 0; col < windowCols; col++) {
          if (Math.random() > 0.4) {
            const windowGeometry = new THREE.PlaneGeometry(0.6, 1)
            const windowColor = Math.random() > 0.5 ? 0xffff00 : (Math.random() > 0.5 ? 0x00ffff : 0x00ff88)
            const windowMaterial = new THREE.MeshBasicMaterial({
              color: windowColor,
              transparent: true,
              opacity: 0.6 + Math.random() * 0.4
            })
            const windowMesh = new THREE.Mesh(windowGeometry, windowMaterial)
            windowMesh.position.set(
              -width / 2 + 1 + col * 2,
              -height / 2 + 2 + row * 4,
              depth / 2 + 0.01
            )
            building.add(windowMesh)
          }
        }
      }

      // 楼顶装饰
      if (height > 30) {
        const antennaGeometry = new THREE.CylinderGeometry(0.1, 0.1, 8, 8)
        const antennaMaterial = new THREE.MeshStandardMaterial({
          color: 0x444466,
          metalness: 0.9,
          roughness: 0.3
        })
        const antenna = new THREE.Mesh(antennaGeometry, antennaMaterial)
        antenna.position.y = height / 2 + 4
        building.add(antenna)

        const lightGeometry = new THREE.SphereGeometry(0.2, 8, 8)
        const lightMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 })
        const light = new THREE.Mesh(lightGeometry, lightMaterial)
        light.position.y = height / 2 + 8
        building.add(light)
      }

      const buildingShape = new CANNON.Box(new CANNON.Vec3(width / 2, height / 2, depth / 2))
      const buildingBody = new CANNON.Body({ mass: 0 })
      buildingBody.addShape(buildingShape)
      buildingBody.position.set(x, height / 2, z)
      this.world.addBody(buildingBody)

      this.buildings.push(building)
      this.scene.add(building)
    }
  }

  private createEnemies(): void {
    for (let i = 0; i < 15; i++) {
      this.spawnEnemy()
    }

    // 创建Boss房间
    this.createBossRoom()
  }

  private createBossRoom(): void {
    // Boss房间位置
    const bossRoomX = 80
    const bossRoomZ = 80
    this.bossRoom = { x: bossRoomX, z: bossRoomZ, radius: 25 }

    // Boss房间地面标记
    const roomGeometry = new THREE.CircleGeometry(25, 32)
    const roomMaterial = new THREE.MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.15,
      side: THREE.DoubleSide
    })
    const room = new THREE.Mesh(roomGeometry, roomMaterial)
    room.rotation.x = -Math.PI / 2
    room.position.set(bossRoomX, 0.05, bossRoomZ)
    this.scene.add(room)

    // 房间边界光柱
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2
      const pillarGeometry = new THREE.CylinderGeometry(0.3, 0.3, 30, 8)
      const pillarMaterial = new THREE.MeshBasicMaterial({
        color: 0xff0000,
        transparent: true,
        opacity: 0.4
      })
      const pillar = new THREE.Mesh(pillarGeometry, pillarMaterial)
      pillar.position.set(
        bossRoomX + Math.cos(angle) * 25,
        15,
        bossRoomZ + Math.sin(angle) * 25
      )
      this.scene.add(pillar)
    }

    // Boss房间入口光门
    const gateGeometry = new THREE.BoxGeometry(8, 12, 0.5)
    const gateMaterial = new THREE.MeshBasicMaterial({
      color: 0xff0000,
      transparent: true,
      opacity: 0.5
    })
    const gate = new THREE.Mesh(gateGeometry, gateMaterial)
    gate.position.set(bossRoomX - 25, 6, bossRoomZ)
    this.scene.add(gate)

    // 提示文本
    const bossHint = document.createElement('div')
    bossHint.style.cssText = `
      position: absolute;
      bottom: 150px;
      left: 50%;
      transform: translateX(-50%);
      color: #ff0000;
      font-size: 18px;
      text-shadow: 0 0 10px #ff0000;
      animation: bossWarning 1s infinite;
    `
    bossHint.textContent = '⚠ BOSS房间已开放 - 前往红色区域挑战!'
    document.body.appendChild(bossHint)
    setTimeout(() => bossHint.remove(), 8000)
  }

  private spawnBoss(): void {
    if (this.boss) return

    const bossType: 'titan' | 'spirit' = Math.random() > 0.5 ? 'titan' : 'spirit'
    const bossGroup = new THREE.Group()

    if (bossType === 'titan') {
      // === 机甲泰坦 - 精美版 ===
      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: 0x2a2a2a,
        metalness: 0.95,
        roughness: 0.2,
        emissive: 0xff2200,
        emissiveIntensity: 0.2
      })

      // 躯干
      const torsoGeometry = new THREE.BoxGeometry(4.5, 7, 3.5)
      const torso = new THREE.Mesh(torsoGeometry, bodyMaterial)
      torso.position.y = 4
      torso.castShadow = true
      bossGroup.add(torso)

      // 胸甲细节
      const chestPlateGeometry = new THREE.BoxGeometry(3.5, 3, 0.5)
      const chestPlateMaterial = new THREE.MeshStandardMaterial({
        color: 0x3a3a3a,
        metalness: 0.95,
        roughness: 0.15,
        emissive: 0xff4400,
        emissiveIntensity: 0.4
      })
      const chestPlate = new THREE.Mesh(chestPlateGeometry, chestPlateMaterial)
      chestPlate.position.set(0, 4.5, 1.8)
      bossGroup.add(chestPlate)

      // 头部 - 战斗头盔
      const headGeometry = new THREE.BoxGeometry(2, 2.5, 2)
      const headMaterial = new THREE.MeshStandardMaterial({
        color: 0x333333,
        metalness: 0.9,
        roughness: 0.25
      })
      const head = new THREE.Mesh(headGeometry, headMaterial)
      head.position.set(0, 8, 0)
      head.castShadow = true
      bossGroup.add(head)

      // 头盔尖刺
      const spikeMaterial = new THREE.MeshStandardMaterial({
        color: 0xff0000,
        emissive: 0xff0000,
        emissiveIntensity: 0.8,
        metalness: 0.9,
        roughness: 0.1
      })
      const headSpike = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.5, 6), spikeMaterial)
      headSpike.position.set(0, 9.8, 0)
      bossGroup.add(headSpike)

      // 眼睛 - 红色发光
      const eyeGeometry = new THREE.SphereGeometry(0.5, 12, 12)
      const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 })
      const leftEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
      leftEye.position.set(-0.6, 8.3, 1.2)
      bossGroup.add(leftEye)
      const rightEye = new THREE.Mesh(eyeGeometry, eyeMaterial)
      rightEye.position.set(0.6, 8.3, 1.2)
      bossGroup.add(rightEye)

      // 眼睛发光
      const leftEyeLight = new THREE.PointLight(0xff0000, 2, 8)
      leftEyeLight.position.copy(leftEye.position)
      bossGroup.add(leftEyeLight)
      const rightEyeLight = new THREE.PointLight(0xff0000, 2, 8)
      rightEyeLight.position.copy(rightEye.position)
      bossGroup.add(rightEyeLight)

      // 手臂 - 巨大机械臂
      const armMaterial = new THREE.MeshStandardMaterial({
        color: 0x2a2a2a,
        metalness: 0.9,
        roughness: 0.25
      })

      // 上臂
      const upperArmGeometry = new THREE.BoxGeometry(1.5, 3, 1.5)
      const leftUpperArm = new THREE.Mesh(upperArmGeometry, armMaterial)
      leftUpperArm.position.set(-3.2, 5, 0)
      leftUpperArm.castShadow = true
      bossGroup.add(leftUpperArm)
      const rightUpperArm = new THREE.Mesh(upperArmGeometry, armMaterial)
      rightUpperArm.position.set(3.2, 5, 0)
      rightUpperArm.castShadow = true
      bossGroup.add(rightUpperArm)

      // 前臂 - 加装武器
      const forearmGeometry = new THREE.BoxGeometry(1.8, 4, 1.8)
      const leftForearm = new THREE.Mesh(forearmGeometry, armMaterial)
      leftForearm.position.set(-3.5, 2, 0)
      leftForearm.castShadow = true
      bossGroup.add(leftForearm)
      const rightForearm = new THREE.Mesh(forearmGeometry, armMaterial)
      rightForearm.position.set(3.5, 2, 0)
      rightForearm.castShadow = true
      bossGroup.add(rightForearm)

      // 拳头
      const fistGeometry = new THREE.SphereGeometry(1, 12, 12)
      const fistMaterial = new THREE.MeshStandardMaterial({
        color: 0x1a1a1a,
        metalness: 0.95,
        roughness: 0.1
      })
      const leftFist = new THREE.Mesh(fistGeometry, fistMaterial)
      leftFist.position.set(-3.5, 0.2, 0.5)
      leftFist.scale.set(1, 0.8, 1.2)
      bossGroup.add(leftFist)
      const rightFist = new THREE.Mesh(fistGeometry, fistMaterial)
      rightFist.position.set(3.5, 0.2, 0.5)
      rightFist.scale.set(1, 0.8, 1.2)
      bossGroup.add(rightFist)

      // 肩部装甲
      const shoulderGeometry = new THREE.DodecahedronGeometry(1.2, 0)
      const shoulderMaterial = new THREE.MeshStandardMaterial({
        color: 0x3a3a3a,
        metalness: 0.9,
        roughness: 0.2,
        emissive: 0xff3300,
        emissiveIntensity: 0.3
      })
      const leftShoulder = new THREE.Mesh(shoulderGeometry, shoulderMaterial)
      leftShoulder.position.set(-2.8, 7, 0)
      leftShoulder.castShadow = true
      bossGroup.add(leftShoulder)
      const rightShoulder = new THREE.Mesh(shoulderGeometry, shoulderMaterial)
      rightShoulder.position.set(2.8, 7, 0)
      rightShoulder.castShadow = true
      bossGroup.add(rightShoulder)

      // 肩部炮
      const cannonGeometry = new THREE.CylinderGeometry(0.6, 0.8, 2.5, 12)
      const cannonMaterial = new THREE.MeshStandardMaterial({
        color: 0x444444,
        metalness: 0.95,
        roughness: 0.15,
        emissive: 0xff6600,
        emissiveIntensity: 0.5
      })
      const leftCannon = new THREE.Mesh(cannonGeometry, cannonMaterial)
      leftCannon.rotation.z = Math.PI / 2
      leftCannon.position.set(-4, 7.5, 0)
      bossGroup.add(leftCannon)
      const rightCannon = new THREE.Mesh(cannonGeometry, cannonMaterial)
      rightCannon.rotation.z = Math.PI / 2
      rightCannon.position.set(4, 7.5, 0)
      bossGroup.add(rightCannon)

      // 核心 - 能量核心
      const coreGeometry = new THREE.SphereGeometry(1, 16, 16)
      const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xff4400 })
      const core = new THREE.Mesh(coreGeometry, coreMaterial)
      core.position.set(0, 4, 2)
      core.name = 'bossCore'
      bossGroup.add(core)
      // 核心光晕
      const coreGlow = new THREE.PointLight(0xff4400, 3, 10)
      coreGlow.position.copy(core.position)
      bossGroup.add(coreGlow)

      // 腿部
      const legGeometry = new THREE.BoxGeometry(1.5, 4, 2)
      const leftLeg = new THREE.Mesh(legGeometry, armMaterial)
      leftLeg.position.set(-1.5, -1, 0)
      leftLeg.castShadow = true
      bossGroup.add(leftLeg)
      const rightLeg = new THREE.Mesh(legGeometry, armMaterial)
      rightLeg.position.set(1.5, -1, 0)
      rightLeg.castShadow = true
      bossGroup.add(rightLeg)

      // 脚部
      const footGeometry = new THREE.BoxGeometry(2, 1, 3)
      const leftFoot = new THREE.Mesh(footGeometry, armMaterial)
      leftFoot.position.set(-1.5, -3.5, 0.3)
      bossGroup.add(leftFoot)
      const rightFoot = new THREE.Mesh(footGeometry, armMaterial)
      rightFoot.position.set(1.5, -3.5, 0.3)
      bossGroup.add(rightFoot)

      this.boss = {
        name: '机甲泰坦',
        type: 'titan',
        hp: 2000,
        maxHp: 2000,
        mesh: bossGroup,
        phase: 0,
        attackCooldown: 0,
        isInvulnerable: false,
        isEnraged: false
      }
    } else {
      // === 精神体 - 精美版 ===
      const bodyMaterial = new THREE.MeshStandardMaterial({
        color: 0x440044,
        emissive: 0xff00ff,
        emissiveIntensity: 1,
        metalness: 0.7,
        roughness: 0.15,
        transparent: true,
        opacity: 0.85,
        wireframe: false
      })

      // 主体 - 复杂多面体
      const bodyGeometry = new THREE.IcosahedronGeometry(3.5, 2)
      const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
      body.position.y = 5
      body.castShadow = true
      bossGroup.add(body)

      // 内部发光核心
      const innerCoreGeometry = new THREE.IcosahedronGeometry(2, 1)
      const innerCoreMaterial = new THREE.MeshBasicMaterial({
        color: 0xff00ff,
        transparent: true,
        opacity: 0.9
      })
      const innerCore = new THREE.Mesh(innerCoreGeometry, innerCoreMaterial)
      innerCore.position.y = 5
      innerCore.name = 'bossCore'
      bossGroup.add(innerCore)

      // 外层能量场
      const outerFieldGeometry = new THREE.IcosahedronGeometry(4, 1)
      const outerFieldMaterial = new THREE.MeshBasicMaterial({
        color: 0x880088,
        transparent: true,
        opacity: 0.3,
        wireframe: true
      })
      const outerField = new THREE.Mesh(outerFieldGeometry, outerFieldMaterial)
      outerField.position.y = 5
      bossGroup.add(outerField)

      // 核心光晕
      const coreGlow = new THREE.PointLight(0xff00ff, 4, 15)
      coreGlow.position.y = 5
      bossGroup.add(coreGlow)

      // 环绕环 - 更多更复杂
      for (let i = 0; i < 5; i++) {
        const ringRadius = 4.5 + i * 0.8
        const ringGeometry = new THREE.TorusGeometry(ringRadius, 0.08 + i * 0.02, 8, 48)
        const ringMaterial = new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff00ff : 0x00ffff,
          transparent: true,
          opacity: 0.7 - i * 0.1
        })
        const ring = new THREE.Mesh(ringGeometry, ringMaterial)
        ring.position.y = 5
        ring.rotation.x = Math.PI / 2 + i * 0.25
        ring.rotation.z = i * 0.5
        ring.name = `ring${i}`
        bossGroup.add(ring)
      }

      // 漂浮碎片
      const fragmentGeometry = new THREE.OctahedronGeometry(0.5, 0)
      const fragmentMaterial = new THREE.MeshStandardMaterial({
        color: 0xff00ff,
        emissive: 0xff00ff,
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.8
      })
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2
        const fragment = new THREE.Mesh(fragmentGeometry, fragmentMaterial)
        fragment.position.set(
          Math.cos(angle) * 3,
          5 + Math.sin(i * 1.5) * 1.5,
          Math.sin(angle) * 3
        )
        fragment.name = `fragment${i}`
        bossGroup.add(fragment)
      }

      // 眼睛
      const spiritEyeGeometry = new THREE.SphereGeometry(0.4, 12, 12)
      const spiritEyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
      const leftSpiritEye = new THREE.Mesh(spiritEyeGeometry, spiritEyeMaterial)
      leftSpiritEye.position.set(-1, 5.5, 2.5)
      bossGroup.add(leftSpiritEye)
      const rightSpiritEye = new THREE.Mesh(spiritEyeGeometry, spiritEyeMaterial)
      rightSpiritEye.position.set(1, 5.5, 2.5)
      bossGroup.add(rightSpiritEye)

      this.boss = {
        name: '精神体',
        type: 'spirit',
        hp: 1500,
        maxHp: 1500,
        mesh: bossGroup,
        phase: 0,
        attackCooldown: 0,
        isInvulnerable: false,
        isEnraged: false
      }
    }

    // Boss位置
    if (this.bossRoom) {
      bossGroup.position.set(this.bossRoom.x, 0, this.bossRoom.z)
    }

    this.scene.add(bossGroup)

    // 显示Boss警告
    this.showBossWarning(this.boss.name)

    // 显示Boss血条
    this.bossHPBar.style.display = 'block'
    this.bossNameDisplay.style.display = 'block'
    this.bossNameDisplay.textContent = this.boss.name

    // 更新任务
    this.updateQuestUI()
  }

  private showBossWarning(bossName: string): void {
    const warning = document.createElement('div')
    warning.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(255, 0, 0, 0.3);
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      animation: bossWarning 0.5s infinite;
    `
    warning.innerHTML = `
      <div style="color: #ff0000; font-size: 60px; font-weight: bold; text-shadow: 0 0 30px #ff0000;">
        ⚠ ${bossName} 出现! ⚠
      </div>
    `
    document.body.appendChild(warning)
    setTimeout(() => warning.remove(), 3000)
  }

  private updateBoss(delta: number): void {
    if (!this.boss) return

    const boss = this.boss
    const playerPos = this.playerMesh.position

    // 检查是否进入狂暴模式
    if (boss.hp <= boss.maxHp * 0.3 && !boss.isEnraged) {
      boss.isEnraged = true
      this.showSkillMessage('⚠ BOSS狂暴模式!')
      // 狂暴特效
      boss.mesh.children.forEach(child => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
          child.material.emissiveIntensity = 1
        }
      })
    }

    // Boss动画
    const time = Date.now() * 0.001

    if (boss.type === 'titan') {
      // 悬浮动画
      boss.mesh.position.y = Math.sin(time) * 0.5

      // 追踪玩家
      const toPlayer = new THREE.Vector3().subVectors(playerPos, boss.mesh.position)
      toPlayer.y = 0
      const dist = toPlayer.length()

      if (dist > 8) {
        toPlayer.normalize()
        boss.mesh.position.x += toPlayer.x * 3 * delta
        boss.mesh.position.z += toPlayer.z * 3 * delta
      }

      // 攻击逻辑
      boss.attackCooldown -= delta
      if (boss.attackCooldown <= 0 && dist < 15) {
        this.bossAttack()
        boss.attackCooldown = boss.isEnraged ? 1.5 : 2.5
      }
    } else if (boss.type === 'spirit') {
      // 快速环绕
      boss.mesh.rotation.y += delta * 2

      // 精神体悬浮
      boss.mesh.position.y = 4 + Math.sin(time * 3) * 1

      // 追踪玩家
      const toPlayer = new THREE.Vector3().subVectors(playerPos, boss.mesh.position)
      toPlayer.y = 0
      const dist = toPlayer.length()

      if (dist > 10) {
        toPlayer.normalize()
        boss.mesh.position.x += toPlayer.x * 5 * delta
        boss.mesh.position.z += toPlayer.z * 5 * delta
      }

      // 攻击
      boss.attackCooldown -= delta
      if (boss.attackCooldown <= 0) {
        this.bossAttack()
        boss.attackCooldown = boss.isEnraged ? 1 : 2
      }
    }

    // 更新血条
    const hpFill = document.getElementById('boss-hp-fill')
    const hpFlash = document.getElementById('boss-hp-flash')
    if (hpFill) {
      const hpPercent = (boss.hp / boss.maxHp) * 100
      hpFill.style.width = `${hpPercent}%`
      // 受伤闪烁效果
      if (hpFlash) {
        hpFlash.style.opacity = '0.5'
        hpFlash.style.transition = 'opacity 0.1s'
        setTimeout(() => {
          if (hpFlash) {
            hpFlash.style.opacity = '0'
            hpFlash.style.transition = 'opacity 0.3s'
          }
        }, 100)
      }
      // 血量低时变色
      if (hpPercent < 30) {
        hpFill.style.background = 'linear-gradient(90deg, #ff0000, #ff0040)'
      } else if (hpPercent < 60) {
        hpFill.style.background = 'linear-gradient(90deg, #ff3300, #ff6600)'
      }
    }

    // 检测玩家攻击Boss
    const weapon = WEAPONS[this.currentWeapon]
    const dist = boss.mesh.position.distanceTo(this.playerMesh.position)
    if (dist < weapon.range) {
      // 冷却时间检测
      const now = Date.now() / 1000
      if (now - weapon.lastAttack >= weapon.cooldown * 0.5) {
        const damage = weapon.damage + this.playerState.level * 5
        const isCrit = Math.random() < 0.2
        const finalDamage = isCrit ? damage * 1.5 : damage

        this.damageBoss(finalDamage)
        this.createHitEffect(boss.mesh.position.clone().add(new THREE.Vector3(0, 2, 0)))
        this.createDamageNumber(boss.mesh.position.clone().add(new THREE.Vector3(0, 3, 0)), finalDamage, isCrit)

        // 击退效果
        const dir = new THREE.Vector3().subVectors(boss.mesh.position, this.playerMesh.position).normalize()
        boss.mesh.position.add(dir.multiplyScalar(0.5))
      }
    }
  }

  private bossAttack(): void {
    if (!this.boss) return

    const boss = this.boss
    const playerPos = this.playerMesh.position

    if (boss.type === 'titan') {
      // 拳击攻击
      const dist = boss.mesh.position.distanceTo(playerPos)
      if (dist < 8) {
        this.playerState.hp -= boss.isEnraged ? 25 : 15
        this.updateUI()
        this.createHitEffect(playerPos.clone())
        this.showHitEffect()
      }

      // 导弹攻击 (远程)
      if (boss.isEnraged) {
        this.fireBossMissile()
      }
    } else if (boss.type === 'spirit') {
      // 精神冲击波
      const dist = boss.mesh.position.distanceTo(playerPos)
      if (dist < 20) {
        this.playerState.hp -= boss.isEnraged ? 20 : 10
        this.updateUI()
        this.createHitEffect(playerPos.clone())
        this.showHitEffect()
      }
    }

    // 检查玩家死亡
    if (this.playerState.hp <= 0) {
      this.playerState.hp = this.playerState.maxHp
      this.playerState.score = Math.max(0, this.playerState.score - 50)
      this.playerBody.position.set(0, CONFIG.player.height, 0)
      this.playerBody.velocity.set(0, 0, 0)
      this.updateUI()
    }
  }

  private fireBossMissile(): void {
    if (!this.boss) return

    const playerPos = this.playerMesh.position.clone()
    playerPos.y += 1

    const missileGeometry = new THREE.SphereGeometry(0.3, 8, 8)
    const missileMaterial = new THREE.MeshBasicMaterial({ color: 0xff6600 })
    const missile = new THREE.Mesh(missileGeometry, missileMaterial)

    const startPos = this.boss.mesh.position.clone()
    startPos.y += 5
    missile.position.copy(startPos)

    const direction = new THREE.Vector3().subVectors(playerPos, startPos).normalize()

    // 追踪导弹
    const missileData = {
      mesh: missile,
      velocity: direction.multiplyScalar(25),
      life: 5,
      target: playerPos
    }

    this.scene.add(missile)

    // 导弹更新
    const updateMissile = () => {
      if (!this.boss) {
        this.scene.remove(missile)
        return
      }

      // 更新方向追踪玩家
      const newDir = new THREE.Vector3().subVectors(this.playerMesh.position, missile.position).normalize()
      missileData.velocity.lerp(newDir.multiplyScalar(25), 0.1)

      missile.position.add(missileData.velocity.clone().multiplyScalar(0.016))
      missileData.life -= 0.016

      // 检测碰撞
      if (missile.position.distanceTo(this.playerMesh.position) < 1.5) {
        this.playerState.hp -= 20
        this.updateUI()
        this.createHitEffect(this.playerMesh.position.clone())
        this.showHitEffect()
        this.scene.remove(missile)
        return
      }

      if (missileData.life > 0) {
        requestAnimationFrame(updateMissile)
      } else {
        this.scene.remove(missile)
      }
    }
    updateMissile()
  }

  private damageBoss(damage: number): void {
    if (!this.boss || this.boss.isInvulnerable) return

    this.boss.hp -= damage

    // 受伤特效
    this.createHitEffect(this.boss.mesh.position.clone())

    if (this.boss.hp <= 0) {
      this.onBossDefeated()
    }
  }

  private onBossDefeated(): void {
    if (!this.boss) return

    this.bossDefeated = true

    const pos = this.boss.mesh.position.clone()

    // 爆炸特效
    for (let i = 0; i < 50; i++) {
      const geometry = new THREE.SphereGeometry(0.5, 8, 8)
      const material = new THREE.MeshBasicMaterial({
        color: Math.random() > 0.5 ? 0xffd700 : (Math.random() > 0.5 ? 0xff0000 : 0x00ffff),
        transparent: true,
        opacity: 0.8
      })
      const particle = new THREE.Mesh(geometry, material)
      particle.position.copy(pos)
      particle.userData = {
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 30,
          Math.random() * 20,
          (Math.random() - 0.5) * 30
        ),
        life: 2
      }
      this.scene.add(particle)

      const updateParticle = () => {
        particle.userData.velocity.y -= 15 * 0.016
        particle.position.add(particle.userData.velocity.clone().multiplyScalar(0.016))
        particle.userData.life -= 0.016
        particle.material.opacity = particle.userData.life * 0.4
        if (particle.userData.life > 0) {
          requestAnimationFrame(updateParticle)
        } else {
          this.scene.remove(particle)
          geometry.dispose()
          material.dispose()
        }
      }
      updateParticle()
    }

    // 奖励
    this.playerState.score += 500
    this.playerState.exp += 200
    this.checkLevelUp()

    // 更新任务
    this.updateQuestProgress('boss', 'titan')

    // 隐藏Boss血条
    this.bossHPBar.style.display = 'none'
    this.bossNameDisplay.style.display = 'none'

    // 移除Boss
    this.scene.remove(this.boss.mesh)
    this.boss = null

    this.updateUI()

    // 胜利消息
    const victory = document.createElement('div')
    victory.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      color: #ffd700;
      font-size: 50px;
      font-weight: bold;
      text-shadow: 0 0 30px #ffd700;
      animation: skillMessage 3s ease-out forwards;
    `
    victory.textContent = '🎉 BOSS击败! 🎉'
    document.body.appendChild(victory)
    setTimeout(() => victory.remove(), 3000)
  }

  private checkBossRoom(): void {
    if (this.boss || !this.bossRoom) return

    const playerPos = this.playerMesh.position
    const dist = Math.sqrt(
      Math.pow(playerPos.x - this.bossRoom.x, 2) +
      Math.pow(playerPos.z - this.bossRoom.z, 2)
    )

    if (dist < this.bossRoom.radius) {
      this.spawnBoss()
    }
  }

  private spawnEnemy(): void {
    const enemyGroup = new THREE.Group()

    // 主体
    const bodyGeometry = new THREE.IcosahedronGeometry(0.7, 1)
    const bodyMaterial = new THREE.MeshStandardMaterial({
      color: CONFIG.colors.enemy,
      emissive: CONFIG.colors.enemy,
      emissiveIntensity: 0.5,
      metalness: 0.8,
      roughness: 0.2,
      wireframe: false
    })
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial)
    body.castShadow = true
    enemyGroup.add(body)

    // 核心
    const coreGeometry = new THREE.SphereGeometry(0.35, 16, 16)
    const coreMaterial = new THREE.MeshBasicMaterial({ color: 0xff0000 })
    const core = new THREE.Mesh(coreGeometry, coreMaterial)
    enemyGroup.add(core)

    // 环绕环
    const ringGeometry = new THREE.TorusGeometry(1, 0.08, 8, 32)
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0xff6600,
      transparent: true,
      opacity: 0.8
    })
    const ring1 = new THREE.Mesh(ringGeometry, ringMaterial)
    ring1.rotation.x = Math.PI / 2
    enemyGroup.add(ring1)
    const ring2 = new THREE.Mesh(ringGeometry, ringMaterial.clone())
    ring2.rotation.y = Math.PI / 2
    enemyGroup.add(ring2)

    let x: number, z: number
    do {
      x = (Math.random() - 0.5) * CONFIG.world.size * 0.7
      z = (Math.random() - 0.5) * CONFIG.world.size * 0.7
    } while (Math.abs(x) < 30 && Math.abs(z) < 30)

    enemyGroup.position.set(x, 2.5, z)

    const enemy: Enemy = {
      mesh: enemyGroup,
      hp: 80,
      maxHp: 80,
      speed: 4 + Math.random() * 3,
      originX: x,
      originZ: z,
      phase: Math.random() * Math.PI * 2,
      type: Math.random() > 0.7 ? 'elite' : 'normal',
      attackCooldown: 0
    }

    if (enemy.type === 'elite') {
      enemy.hp = 200
      enemy.maxHp = 200
      enemy.speed = 6
      body.scale.setScalar(1.5)
    }

    this.enemies.push(enemy)
    this.scene.add(enemyGroup)
  }

  private createCollectibles(): void {
    // 水晶
    for (let i = 0; i < 40; i++) {
      const crystalGeometry = new THREE.OctahedronGeometry(0.5, 0)
      const crystalMaterial = new THREE.MeshStandardMaterial({
        color: CONFIG.colors.collectible,
        emissive: CONFIG.colors.collectible,
        emissiveIntensity: 0.9,
        metalness: 0.9,
        roughness: 0.1,
        transparent: true,
        opacity: 0.95
      })

      const crystal = new THREE.Mesh(crystalGeometry, crystalMaterial)

      let x: number, z: number
      do {
        x = (Math.random() - 0.5) * CONFIG.world.size * 0.75
        z = (Math.random() - 0.5) * CONFIG.world.size * 0.75
      } while (Math.abs(x) < 8 && Math.abs(z) < 8)

      crystal.position.set(x, 1.5, z)
      crystal.userData = { type: 'crystal', value: 10, baseY: 1.5, index: i }

      // 光晕
      const glowGeometry = new THREE.SphereGeometry(0.8, 16, 16)
      const glowMaterial = new THREE.MeshBasicMaterial({
        color: CONFIG.colors.collectible,
        transparent: true,
        opacity: 0.15
      })
      const glow = new THREE.Mesh(glowGeometry, glowMaterial)
      crystal.add(glow)

      this.collectibles.push(crystal)
      this.scene.add(crystal)
    }

    // 血包
    for (let i = 0; i < 8; i++) {
      const hpGeometry = new THREE.BoxGeometry(0.5, 0.5, 0.5)
      const hpMaterial = new THREE.MeshStandardMaterial({
        color: 0xff3366,
        emissive: 0xff3366,
        emissiveIntensity: 0.6,
        metalness: 0.5,
        roughness: 0.3
      })

      const hpPack = new THREE.Mesh(hpGeometry, hpMaterial)

      let x: number, z: number
      do {
        x = (Math.random() - 0.5) * CONFIG.world.size * 0.7
        z = (Math.random() - 0.5) * CONFIG.world.size * 0.7
      } while (Math.abs(x) < 10 && Math.abs(z) < 10)

      hpPack.position.set(x, 0.8, z)
      hpPack.userData = { type: 'health', value: 30, baseY: 0.8, index: i }

      // 加号
      const plusGeometry = new THREE.BoxGeometry(0.3, 0.08, 0.08)
      const plusMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
      const plusH = new THREE.Mesh(plusGeometry, plusMaterial)
      hpPack.add(plusH)
      const plusV = new THREE.Mesh(plusGeometry, plusMaterial)
      plusV.rotation.y = Math.PI / 2
      hpPack.add(plusV)

      this.collectibles.push(hpPack)
      this.scene.add(hpPack)
    }

    // 金币
    for (let i = 0; i < 20; i++) {
      const coinGeometry = new THREE.CylinderGeometry(0.3, 0.3, 0.08, 16)
      const coinMaterial = new THREE.MeshStandardMaterial({
        color: 0xffd700,
        emissive: 0xffa500,
        emissiveIntensity: 0.4,
        metalness: 0.9,
        roughness: 0.2
      })

      const coin = new THREE.Mesh(coinGeometry, coinMaterial)

      let x: number, z: number
      do {
        x = (Math.random() - 0.5) * CONFIG.world.size * 0.7
        z = (Math.random() - 0.5) * CONFIG.world.size * 0.7
      } while (Math.abs(x) < 8 && Math.abs(z) < 8)

      coin.position.set(x, 1, z)
      coin.rotation.x = Math.PI / 2
      coin.userData = { type: 'coin', value: 25, baseY: 1, index: i }

      this.collectibles.push(coin)
      this.scene.add(coin)
    }
  }

  private createAmbientParticles(): void {
    const particleCount = 1000
    const positions = new Float32Array(particleCount * 3)
    const colors = new Float32Array(particleCount * 3)

    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * CONFIG.world.size
      positions[i * 3 + 1] = Math.random() * 30 + 2
      positions[i * 3 + 2] = (Math.random() - 0.5) * CONFIG.world.size

      const colorChoice = Math.random()
      if (colorChoice < 0.4) {
        colors[i * 3] = 0
        colors[i * 3 + 1] = 1
        colors[i * 3 + 2] = 1
      } else if (colorChoice < 0.7) {
        colors[i * 3] = 1
        colors[i * 3 + 1] = 0
        colors[i * 3 + 2] = 1
      } else {
        colors[i * 3 + 1] = 1
      }
    }

    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const material = new THREE.PointsMaterial({
      size: 0.3,
      vertexColors: true,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending
    })

    this.particles = new THREE.Points(geometry, material)
    this.scene.add(this.particles)
  }

  private setupControls(): void {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.key.toLowerCase())
      if (e.key === ' ') {
        if (this.isGrounded) {
          this.playerBody.velocity.y = CONFIG.player.jumpForce
          this.isGrounded = false
        }
        e.preventDefault()
      }
      if (e.key.toLowerCase() === 'q') {
        this.performAttack()
      }
      if (e.key.toLowerCase() === 'e') {
        this.performDash()
      }
      // 武器切换 (1-4)
      if (e.key >= '1' && e.key <= '4') {
        this.switchWeapon(parseInt(e.key) - 1)
      }
      // 技能使用 (F1-F4)
      if (e.key === 'F1') this.useSkill(0)
      if (e.key === 'F2') this.useSkill(1)
      if (e.key === 'F3') this.useSkill(2)
      if (e.key === 'F4') this.useSkill(3)
      // 成就面板 (H键)
      if (e.key.toLowerCase() === 'h') this.toggleAchievementPanel()
      // 暂停 (ESC键)
      if (e.key === 'Escape') this.togglePause()
    })

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase())
    })

    this.renderer.domElement.addEventListener('click', () => {
      if (!document.pointerLockElement) {
        this.renderer.domElement.requestPointerLock()
      } else {
        this.performAttack()
      }
    })

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement) {
        this.cameraRotation.y -= e.movementX * 0.002
        this.cameraRotation.x -= e.movementY * 0.002
        this.cameraRotation.x = Math.max(-Math.PI / 2.5, Math.min(Math.PI / 2.5, this.cameraRotation.x))
      }
    })

    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(window.innerWidth, window.innerHeight)
    })
  }

  private performAttack(): void {
    const weapon = WEAPONS[this.currentWeapon]
    const now = Date.now() / 1000
    if (now - weapon.lastAttack < weapon.cooldown) return

    weapon.lastAttack = now
    this.playerState.attackCombo = (this.playerState.attackCombo + 1) % 3

    // 远程武器 - 发射投射物
    if (weapon.type === 'ranged') {
      this.fireProjectile()
      return
    }

    // 近战武器 - 扇形攻击
    const attackRange = weapon.range

    // 攻击指示器
    this.attackIndicator.position.copy(this.playerMesh.position)
    this.attackIndicator.scale.setScalar(weapon.range / 2)
    ;(this.attackIndicator.material as THREE.MeshBasicMaterial).opacity = 0.6
    ;(this.attackIndicator.material as THREE.MeshBasicMaterial).color.setHex(weapon.color)
    setTimeout(() => {
      ;(this.attackIndicator.material as THREE.MeshBasicMaterial).opacity = 0
    }, 200)

    // 攻击范围内的敌人
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i]
      const dist = this.playerMesh.position.distanceTo(enemy.mesh.position)
      if (dist < attackRange) {
        const damage = weapon.damage + this.playerState.level * 5
        const isCrit = Math.random() < 0.2
        const finalDamage = isCrit ? damage * 1.5 : damage
        enemy.hp -= finalDamage

        // 击退效果
        const dir = new THREE.Vector3()
        dir.subVectors(enemy.mesh.position, this.playerMesh.position).normalize()
        enemy.mesh.position.add(dir.multiplyScalar(2))

        // 受伤特效
        this.createHitEffect(enemy.mesh.position.clone())
        this.createDamageNumber(enemy.mesh.position.clone().add(new THREE.Vector3(0, 1.5, 0)), finalDamage, isCrit)

        if (enemy.hp <= 0) {
          this.enemyDefeated(i)
        }
      }
    }

    // 武器挥动动画
    this.animateWeaponSwing()
  }

  private animateWeaponSwing(): void {
    const weapon = this.weaponMeshes[this.currentWeapon]
    if (!weapon) return

    const startRotX = weapon.rotation.x
    const startRotY = weapon.rotation.y
    const startRotZ = weapon.rotation.z

    const weaponType = WEAPONS[this.currentWeapon].type

    // 根据武器类型使用不同的动画
    if (weaponType === 'melee') {
      // 近战武器 - 大幅度挥砍动画
      let progress = 0
      const duration = 200
      const startTime = Date.now()

      const swingAnim = () => {
        progress = (Date.now() - startTime) / duration
        if (progress < 1) {
          // 挥砍弧线 - 先抬起再挥下
          const swingPhase = progress < 0.3 ? -progress * 3 : (progress - 0.3) * 2.1
          weapon.rotation.x = startRotX + swingPhase * 2.5
          weapon.rotation.y = startRotY + Math.sin(progress * Math.PI) * 1.5
          weapon.rotation.z = startRotZ + Math.sin(progress * Math.PI * 2) * 0.8
          // 武器向前伸出
          weapon.position.z = 0.8 + Math.sin(progress * Math.PI) * 1.5
        }
      }
      const animId = setInterval(swingAnim, 16)
      setTimeout(() => {
        clearInterval(animId)
        weapon.rotation.x = startRotX
        weapon.rotation.y = startRotY
        weapon.rotation.z = startRotZ
        weapon.position.z = 0.8
      }, duration)
    } else {
      // 远程武器 - 后坐力动画
      let progress = 0
      const duration = 100
      const startTime = Date.now()

      const recoilAnim = () => {
        progress = (Date.now() - startTime) / duration
        if (progress < 1) {
          // 后坐力 - 向后然后恢复
          const recoil = Math.sin(progress * Math.PI) * 0.3
          weapon.position.z = 0.8 - recoil
          weapon.rotation.x = startRotX - recoil * 0.5
        }
      }
      const animId = setInterval(recoilAnim, 16)
      setTimeout(() => {
        clearInterval(animId)
        weapon.position.z = 0.8
        weapon.rotation.x = startRotX
      }, duration)
    }

    // 武器发光效果
    const originalIntensity = 0.8
    weapon.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
        child.material.emissiveIntensity = 2
        setTimeout(() => {
          child.material.emissiveIntensity = originalIntensity
        }, 150)
      }
    })
  }

  private performDash(): void {
    if (this.playerState.dashCooldown > 0) return

    this.playerState.dashCooldown = 1

    const cameraDirection = new THREE.Vector3()
    this.camera.getWorldDirection(cameraDirection)
    cameraDirection.y = 0
    cameraDirection.normalize()

    this.playerBody.velocity.x = cameraDirection.x * 40
    this.playerBody.velocity.z = cameraDirection.z * 40
    this.playerBody.velocity.y = 5

    // 冲刺特效
    this.createDashEffect()
  }

  private createHitEffect(position: THREE.Vector3): void {
    const count = 8
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x
      positions[i * 3 + 1] = position.y
      positions[i * 3 + 2] = position.z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: 0xffff00,
      size: 0.4,
      transparent: true,
      opacity: 1
    })

    const points = new THREE.Points(geometry, material)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i++) {
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      ))
    }

    this.scene.add(points)
    this.collectParticleSystems.push({ mesh: points, velocities, life: 0.5 })
  }

  // 创建伤害数字
  private createDamageNumber(position: THREE.Vector3, damage: number, isCrit: boolean = false): void {
    const container = document.getElementById('damage-container')
    if (!container) return

    const element = document.createElement('div')
    element.style.cssText = `
      position: absolute;
      font-family: 'Orbitron', sans-serif;
      font-weight: bold;
      font-size: ${isCrit ? '28px' : '20px'};
      color: ${isCrit ? '#ff0000' : '#ffff00'};
      text-shadow: ${isCrit ? '0 0 10px #ff0000, 0 0 20px #ff6600' : '0 0 8px #ffff00'};
      pointer-events: none;
      white-space: nowrap;
      transform: translate(-50%, -50%);
      z-index: 1000;
    `
    element.textContent = isCrit ? `${Math.floor(damage)}!` : `${Math.floor(damage)}`

    container.appendChild(element)

    this.damageNumbers.push({
      element,
      position: position.clone(),
      life: 1.0,
      velocity: isCrit ? 3 : 2,
      isCrit
    })
  }

  // 更新伤害数字
  private updateDamageNumbers(delta: number): void {
    const container = document.getElementById('damage-container')
    if (!container) return

    for (let i = this.damageNumbers.length - 1; i >= 0; i--) {
      const dmg = this.damageNumbers[i]
      dmg.life -= delta
      dmg.position.y += dmg.velocity * delta

      // 投影3D位置到2D屏幕
      const screenPos = dmg.position.clone().project(this.camera)
      const x = (screenPos.x + 1) / 2 * window.innerWidth
      const y = (-screenPos.y + 1) / 2 * window.innerHeight

      dmg.element.style.left = `${x}px`
      dmg.element.style.top = `${y}px`
      dmg.element.style.opacity = dmg.life.toString()
      dmg.element.style.transform = `translate(-50%, -50%) scale(${1 + (1 - dmg.life) * 0.5})`

      if (dmg.life <= 0) {
        dmg.element.remove()
        this.damageNumbers.splice(i, 1)
      }
    }
  }

  // 显示受击屏幕效果
  private showHitEffect(): void {
    const hitEffect = document.getElementById('hit-effect')
    if (hitEffect) {
      hitEffect.style.boxShadow = 'inset 0 0 100px rgba(255, 0, 0, 0.4)'
      setTimeout(() => {
        hitEffect.style.boxShadow = 'inset 0 0 100px rgba(255, 0, 0, 0)'
      }, 100)
    }
  }

  // 更新低血量警告
  private updateLowHpWarning(): void {
    const warning = document.getElementById('low-hp-warning')
    const hpPercent = this.playerState.hp / this.playerState.maxHp
    if (warning) {
      if (hpPercent <= 0.25) {
        const pulse = 0.3 + Math.sin(Date.now() / 200) * 0.2
        warning.style.opacity = pulse.toString()
        warning.style.boxShadow = `inset 0 0 80px rgba(255, 0, 0, ${pulse})`
      } else {
        warning.style.opacity = '0'
      }
    }
  }

  private updateMiniMap(): void {
    const ctx = this.miniMapCtx
    const mapSize = 150
    const worldSize = CONFIG.world.size
    const scale = mapSize / worldSize

    // 清空画布
    ctx.clearRect(0, 0, mapSize, mapSize)

    // 绘制背景网格
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.1)'
    ctx.lineWidth = 1
    const gridSize = 25
    for (let i = 0; i <= worldSize; i += gridSize) {
      const pos = (i + worldSize / 2) * scale
      ctx.beginPath()
      ctx.moveTo(pos, 0)
      ctx.lineTo(pos, mapSize)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, pos)
      ctx.lineTo(mapSize, pos)
      ctx.stroke()
    }

    // 绘制建筑（蓝点）
    ctx.fillStyle = 'rgba(100, 100, 255, 0.6)'
    for (const building of this.buildings) {
      const x = (building.position.x + worldSize / 2) * scale
      const z = (building.position.z + worldSize / 2) * scale
      ctx.beginPath()
      ctx.arc(x, z, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    // 绘制收集品（金币-黄点，水晶-青点）
    for (const item of this.collectibles) {
      const x = (item.position.x + worldSize / 2) * scale
      const z = (item.position.z + worldSize / 2) * scale
      if (item.userData.type === 'coin') {
        ctx.fillStyle = 'rgba(255, 215, 0, 0.8)'
      } else if (item.userData.type === 'crystal') {
        ctx.fillStyle = 'rgba(0, 255, 255, 0.8)'
      } else if (item.userData.type === 'health') {
        ctx.fillStyle = 'rgba(0, 255, 0, 0.8)'
      } else {
        continue
      }
      ctx.beginPath()
      ctx.arc(x, z, 2, 0, Math.PI * 2)
      ctx.fill()
    }

    // 绘制敌人（红点）
    ctx.fillStyle = 'rgba(255, 51, 102, 0.8)'
    for (const enemy of this.enemies) {
      const x = (enemy.mesh.position.x + worldSize / 2) * scale
      const z = (enemy.mesh.position.z + worldSize / 2) * scale
      const size = enemy.type === 'elite' ? 4 : 2
      ctx.beginPath()
      ctx.arc(x, z, size, 0, Math.PI * 2)
      ctx.fill()
    }

    // 绘制Boss（大红点）
    if (this.boss) {
      const x = (this.boss.mesh.position.x + worldSize / 2) * scale
      const z = (this.boss.mesh.position.z + worldSize / 2) * scale
      ctx.fillStyle = 'rgba(255, 0, 0, 1)'
      ctx.strokeStyle = 'rgba(255, 255, 0, 0.8)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, z, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }

    // 绘制玩家位置（青色点+方向箭头）
    const playerX = (this.playerMesh.position.x + worldSize / 2) * scale
    const playerZ = (this.playerMesh.position.z + worldSize / 2) * scale
    ctx.fillStyle = '#00ffff'
    ctx.beginPath()
    ctx.arc(playerX, playerZ, 4, 0, Math.PI * 2)
    ctx.fill()

    // 绘制玩家朝向
    const cameraDir = new THREE.Vector3()
    this.camera.getWorldDirection(cameraDir)
    const angle = Math.atan2(cameraDir.x, cameraDir.z)
    ctx.strokeStyle = '#00ffff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(playerX, playerZ)
    ctx.lineTo(playerX + Math.sin(angle) * 10, playerZ + Math.cos(angle) * 10)
    ctx.stroke()

    // 绘制边界圆圈
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.3)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(mapSize / 2, mapSize / 2, mapSize / 2 - 2, 0, Math.PI * 2)
    ctx.stroke()
  }

  private checkAchievements(): void {
    const checks = [
      { id: 'first_blood', condition: this.enemyKillCount >= 1 },
      { id: 'killer_10', condition: this.enemyKillCount >= 10 },
      { id: 'killer_50', condition: this.enemyKillCount >= 50 },
      { id: 'killer_100', condition: this.enemyKillCount >= 100 },
      { id: 'rich_10', condition: this.coinsCollected >= 10 },
      { id: 'rich_50', condition: this.coinsCollected >= 50 },
      { id: 'crystal_10', condition: this.crystalsCollected >= 10 },
      { id: 'crystal_50', condition: this.crystalsCollected >= 50 },
      { id: 'boss_killer', condition: this.bossDefeated === true },
      { id: 'max_level', condition: this.playerState.level >= 10 },
      { id: 'survivor', condition: this.playerState.score >= 1000 },
      { id: 'explorer', condition: Math.abs(this.playerMesh.position.x) > 100 || Math.abs(this.playerMesh.position.z) > 100 }
    ]

    for (const check of checks) {
      const achievement = this.achievements.find(a => a.id === check.id)
      if (achievement && !achievement.unlocked && check.condition) {
        achievement.unlocked = true
        this.showAchievement(achievement)
      }
    }
  }

  private showAchievement(achievement: { id: string, nameCN: string, description: string, icon: string }): void {
    const msg = document.createElement('div')
    msg.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: linear-gradient(135deg, rgba(255,215,0,0.2), rgba(0,0,0,0.9));
      border: 2px solid #ffd700;
      border-radius: 15px;
      padding: 20px 30px;
      animation: achievementPop 0.5s ease-out, achievementFade 0.5s ease-in 2.5s forwards;
      pointer-events: none;
      box-shadow: 0 0 30px rgba(255,215,0,0.6);
      z-index: 2000;
    `
    msg.innerHTML = `
      <div style="text-align: center;">
        <div style="font-size: 40px; margin-bottom: 10px;">${achievement.icon}</div>
        <div style="color: #ffd700; font-size: 20px; font-weight: bold; text-shadow: 0 0 10px #ffd700;">🏆 成就解锁!</div>
        <div style="color: #fff; font-size: 16px; margin-top: 8px;">${achievement.nameCN}</div>
        <div style="color: #aaa; font-size: 12px; margin-top: 5px;">${achievement.description}</div>
      </div>
    `
    document.body.appendChild(msg)
    setTimeout(() => msg.remove(), 3500)

    // 更新成就计数
    this.updateAchievementUI()
  }

  private updateAchievementUI(): void {
    const unlockedCount = this.achievements.filter(a => a.unlocked).length
    const badge = document.getElementById('achievement-badge')
    if (badge) {
      badge.textContent = `${unlockedCount}/${this.achievements.length}`
    }
  }

  private createAchievementPanel(): void {
    this.achievementUI = document.createElement('div')
    this.achievementUI.id = 'achievement-panel'
    this.achievementUI.style.cssText = `
      position: absolute;
      top: 320px;
      right: 20px;
      width: 200px;
      max-height: 200px;
      background: rgba(0, 0, 0, 0.7);
      padding: 10px;
      border-radius: 10px;
      border: 2px solid #ffd700;
      overflow-y: auto;
      display: none;
    `
    this.achievementUI.innerHTML = this.getAchievementHTML()
    document.getElementById('game-ui')?.appendChild(this.achievementUI)
  }

  private getAchievementHTML(): string {
    const unlockedCount = this.achievements.filter(a => a.unlocked).length
    let html = `<div style="color: #ffd700; font-size: 14px; font-weight: bold; margin-bottom: 8px; display: flex; justify-content: space-between;">
      <span>🏆 成就</span>
      <span id="achievement-badge">${unlockedCount}/${this.achievements.length}</span>
    </div>`
    for (const a of this.achievements) {
      const opacity = a.unlocked ? 1 : 0.4
      html += `
        <div style="opacity: ${opacity}; padding: 5px; margin-bottom: 5px; background: rgba(255,255,255,0.05); border-radius: 5px; display: flex; align-items: center; gap: 8px;">
          <span style="font-size: 18px;">${a.icon}</span>
          <div>
            <div style="color: #fff; font-size: 11px;">${a.nameCN}</div>
            <div style="color: #888; font-size: 9px;">${a.description}</div>
          </div>
        </div>
      `
    }
    return html
  }

  private toggleAchievementPanel(): void {
    if (this.achievementUI) {
      const display = this.achievementUI.style.display
      this.achievementUI.style.display = display === 'none' ? 'block' : 'none'
    }
  }

  private togglePause(): void {
    this.isPaused = !this.isPaused
    if (this.pauseMenu) {
      this.pauseMenu.style.display = this.isPaused ? 'flex' : 'none'
    }
    if (this.isPaused) {
      document.exitPointerLock()
    } else {
      this.renderer.domElement.requestPointerLock()
    }
  }

  private createDashEffect(): void {
    const count = 15
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      positions[i * 3] = this.playerMesh.position.x + (Math.random() - 0.5) * 2
      positions[i * 3 + 1] = this.playerMesh.position.y + Math.random() * 2
      positions[i * 3 + 2] = this.playerMesh.position.z + (Math.random() - 0.5) * 2
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: CONFIG.colors.player,
      size: 0.5,
      transparent: true,
      opacity: 0.8
    })

    const points = new THREE.Points(geometry, material)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i++) {
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 3
      ))
    }

    this.scene.add(points)
    this.collectParticleSystems.push({ mesh: points, velocities, life: 0.4 })
  }

  private enemyDefeated(index: number): void {
    const enemy = this.enemies[index]

    // 死亡特效
    const pos = enemy.mesh.position.clone()
    for (let i = 0; i < 20; i++) {
      const geometry = new THREE.SphereGeometry(0.2, 8, 8)
      const material = new THREE.MeshBasicMaterial({
        color: enemy.type === 'elite' ? 0xffd700 : CONFIG.colors.enemy,
        transparent: true,
        opacity: 0.8
      })
      const particle = new THREE.Mesh(geometry, material)
      particle.position.copy(pos)
      particle.userData = {
        velocity: new THREE.Vector3(
          (Math.random() - 0.5) * 15,
          Math.random() * 10,
          (Math.random() - 0.5) * 15
        ),
        life: 1
      }
      this.scene.add(particle)

      const updateParticle = () => {
        particle.userData.velocity.y -= 20 * 0.016
        particle.position.add(particle.userData.velocity.clone().multiplyScalar(0.016))
        particle.userData.life -= 0.02
        particle.material.opacity = particle.userData.life * 0.8
        if (particle.userData.life > 0) {
          requestAnimationFrame(updateParticle)
        } else {
          this.scene.remove(particle)
          geometry.dispose()
          material.dispose()
        }
      }
      updateParticle()
    }

    // 奖励
    this.playerState.score += enemy.type === 'elite' ? 100 : 30
    this.playerState.exp += enemy.type === 'elite' ? 50 : 20
    this.checkLevelUp()

    // 移除敌人
    this.scene.remove(enemy.mesh)
    this.enemies.splice(index, 1)

    // 重新生成
    setTimeout(() => this.spawnEnemy(), 3000 + Math.random() * 5000)

    // 更新任务进度
    this.enemyKillCount++
    this.updateQuestProgress('kill', 'enemy')

    this.updateUI()
  }

  private updateQuestProgress(type: string, targetType?: string): void {
    for (const quest of this.quests) {
      if (quest.completed) continue
      if (quest.type !== type) continue
      if (targetType && quest.targetType && quest.targetType !== targetType) continue

      quest.progress++
      if (quest.progress >= quest.target) {
        quest.completed = true
        this.playerState.score += quest.reward
        this.showQuestComplete(quest.name, quest.reward)
      }
    }
    this.updateQuestUI()
  }

  private showQuestComplete(questName: string, reward: number): void {
    const msg = document.createElement('div')
    msg.style.cssText = `
      position: absolute;
      top: 200px;
      right: 20px;
      background: linear-gradient(135deg, rgba(255,215,0,0.2), rgba(0,0,0,0.9));
      border: 2px solid #ffd700;
      border-radius: 10px;
      padding: 15px 25px;
      animation: questPopIn 0.5s ease-out, questFadeOut 0.5s ease-in 1.5s forwards;
      pointer-events: none;
      box-shadow: 0 0 20px rgba(255,215,0,0.5);
    `
    msg.innerHTML = `
      <div style="color: #ffd700; font-size: 18px; font-weight: bold; text-shadow: 0 0 10px #ffd700;">🎉 任务完成!</div>
      <div style="color: #fff; font-size: 14px; margin-top: 5px;">${questName}</div>
      <div style="color: #00ff88; font-size: 20px; font-weight: bold; margin-top: 5px; text-shadow: 0 0 10px #00ff88;">+${reward} ⚡</div>
    `
    document.body.appendChild(msg)
    setTimeout(() => msg.remove(), 2500)
  }

  private checkLevelUp(): void {
    while (this.playerState.exp >= this.playerState.expToNext) {
      this.playerState.exp -= this.playerState.expToNext
      this.playerState.level++
      this.playerState.expToNext = Math.floor(this.playerState.expToNext * 1.3)
      this.playerState.maxHp += 20
      this.playerState.hp = this.playerState.maxHp

      // 升级特效
      this.createLevelUpEffect()
    }
  }

  private createLevelUpEffect(): void {
    const pos = this.playerMesh.position.clone()
    pos.y += 1

    const count = 30
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x
      positions[i * 3 + 1] = pos.y
      positions[i * 3 + 2] = pos.z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: 0xffd700,
      size: 0.6,
      transparent: true,
      opacity: 1
    })

    const points = new THREE.Points(geometry, material)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      velocities.push(new THREE.Vector3(
        Math.cos(angle) * 8,
        10 + Math.random() * 5,
        Math.sin(angle) * 8
      ))
    }

    this.scene.add(points)
    this.collectParticleSystems.push({ mesh: points, velocities, life: 1.2 })
  }

  private createUI(): void {
    const ui = document.createElement('div')
    ui.id = 'game-ui'
    ui.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      font-family: 'Orbitron', 'Segoe UI', sans-serif;
    `

    const topBar = document.createElement('div')
    topBar.style.cssText = `
      position: absolute;
      top: 20px;
      left: 20px;
      right: 20px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    `

    // HP和等级
    const statsDiv = document.createElement('div')
    statsDiv.innerHTML = `
      <div style="background: rgba(0, 0, 0, 0.7); border: 2px solid #ff3366; border-radius: 10px; padding: 12px 20px; margin-bottom: 10px;">
        <div style="display: flex; align-items: center; gap: 10px;">
          <span style="color: #ff3366; font-size: 20px;">❤</span>
          <div style="width: 220px; height: 22px; background: #1a1a2e; border-radius: 6px; overflow: hidden; position: relative;">
            <div id="hp-fill" style="width: 100%; height: 100%; background: linear-gradient(90deg, #ff3366, #ff6699); transition: width 0.3s ease-out, filter 0.1s ease-out;"></div>
          </div>
          <span id="hp-text" style="color: #fff; font-size: 14px;">100/100</span>
        </div>
      </div>
      <div style="background: rgba(0, 0, 0, 0.7); border: 2px solid #00ffff; border-radius: 10px; padding: 10px 20px;">
        <span style="color: #00ffff; font-size: 18px; margin-right: 10px;">LV.</span>
        <span id="level" style="color: #00ffff; font-size: 24px; font-weight: bold;">1</span>
        <div style="width: 200px; height: 10px; background: #1a1a2e; border-radius: 5px; overflow: hidden; margin-top: 8px;">
          <div id="exp-fill" style="width: 0%; height: 100%; background: linear-gradient(90deg, #00ffff, #00ff88); transition: width 0.3s ease-out;"></div>
        </div>
        <span id="exp-text" style="color: #aaa; font-size: 11px;">0/100</span>
      </div>
    `
    statsDiv.id = 'stats-panel'

    // 分数
    const scoreDiv = document.createElement('div')
    scoreDiv.style.cssText = `
      background: rgba(0, 0, 0, 0.7);
      border: 2px solid #00ff88;
      border-radius: 10px;
      padding: 12px 25px;
    `
    scoreDiv.innerHTML = `
      <span style="color: #00ff88; font-size: 22px;">⚡</span>
      <span id="score" style="color: #00ff88; font-size: 28px; font-weight: bold; margin-left: 8px;">0</span>
    `

    topBar.appendChild(statsDiv)
    topBar.appendChild(scoreDiv)
    ui.appendChild(topBar)

    // 底部提示
    const tips = document.createElement('div')
    tips.style.cssText = `
      position: absolute;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      color: rgba(255, 255, 255, 0.5);
      font-size: 13px;
      text-align: center;
    `
    tips.innerHTML = `
      <span style="color: #00ffff;">WASD</span> 移动 |
      <span style="color: #ffff00;">空格</span> 跳跃 |
      <span style="color: #ff6600;">Q/点击</span> 攻击 |
      <span style="color: #00ff88;">E</span> 冲刺 |
      <span style="color: #ff00ff;">鼠标</span> 视角
    `
    ui.appendChild(tips)

    // 准星
    const crosshair = document.createElement('div')
    crosshair.style.cssText = `
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 28px;
      height: 28px;
    `
    crosshair.innerHTML = `
      <svg viewBox="0 0 28 28">
        <circle cx="14" cy="14" r="10" fill="none" stroke="#00ffff" stroke-width="1" opacity="0.4"/>
        <circle cx="14" cy="14" r="3" fill="#00ffff" opacity="0.8"/>
        <line x1="14" y1="2" x2="14" y2="7" stroke="#00ffff" stroke-width="1"/>
        <line x1="14" y1="21" x2="14" y2="26" stroke="#00ffff" stroke-width="1"/>
        <line x1="2" y1="14" x2="7" y2="14" stroke="#00ffff" stroke-width="1"/>
        <line x1="21" y1="14" x2="26" y2="14" stroke="#00ffff" stroke-width="1"/>
      </svg>
    `
    ui.appendChild(crosshair)

    // 伤害数字容器
    const damageContainer = document.createElement('div')
    damageContainer.id = 'damage-container'
    damageContainer.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      overflow: hidden;
    `
    ui.appendChild(damageContainer)

    // 受击屏幕效果
    const hitEffect = document.createElement('div')
    hitEffect.id = 'hit-effect'
    hitEffect.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      box-shadow: inset 0 0 100px rgba(255, 0, 0, 0);
      transition: box-shadow 0.1s ease-out;
    `
    ui.appendChild(hitEffect)

    // 低血量警告效果
    const lowHpWarning = document.createElement('div')
    lowHpWarning.id = 'low-hp-warning'
    lowHpWarning.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
      box-shadow: inset 0 0 80px rgba(255, 0, 0, 0);
      opacity: 0;
      transition: opacity 0.3s;
    `
    ui.appendChild(lowHpWarning)

    // 攻击提示
    const attackHint = document.createElement('div')
    attackHint.id = 'attack-hint'
    attackHint.style.cssText = `
      position: absolute;
      bottom: 60px;
      left: 50%;
      transform: translateX(-50%);
      color: #ff6600;
      font-size: 16px;
      opacity: 0;
      transition: opacity 0.3s;
    `
    attackHint.textContent = '点击或按 Q 攻击'
    ui.appendChild(attackHint)

    // 标题
    const title = document.createElement('div')
    title.style.cssText = `
      position: absolute;
      top: 20px;
      left: 50%;
      transform: translateX(-50%);
      color: #00ffff;
      font-size: 26px;
      font-weight: bold;
      text-shadow: 0 0 20px #00ffff, 0 0 40px #00ffff;
      letter-spacing: 10px;
    `
    title.textContent = '赛博幻境'
    ui.appendChild(title)

    const fontLink = document.createElement('link')
    fontLink.href = 'https://fonts.googleapis.com/css2?family=Orbitron:wght@400;700&display=swap'
    fontLink.rel = 'stylesheet'
    document.head.appendChild(fontLink)

    // 添加CSS动画
    const style = document.createElement('style')
    style.textContent = `
      @keyframes questPopIn {
        0% { transform: scale(0.5); opacity: 0; }
        50% { transform: scale(1.1); }
        100% { transform: scale(1); opacity: 1; }
      }
      @keyframes questFadeOut {
        0% { opacity: 1; transform: translateX(0); }
        100% { opacity: 0; transform: translateX(50px); }
      }
      @keyframes levelUp {
        0% { transform: scale(1); }
        50% { transform: scale(1.3); color: #00ff00; }
        100% { transform: scale(1); }
      }
      @keyframes weaponSwitch {
        0% { transform: translateX(-50%) scale(1); }
        50% { transform: translateX(-50%) scale(1.2); }
        100% { transform: translateX(-50%) scale(1); }
      }
      .weapon-active {
        animation: weaponSwitch 0.3s ease-out;
      }
      @keyframes collectPulse {
        0% { transform: scale(1); opacity: 1; }
        100% { transform: scale(2); opacity: 0; }
      }
      @keyframes achievementPop {
        0% { transform: translate(-50%, -50%) scale(0.3); opacity: 0; }
        50% { transform: translate(-50%, -50%) scale(1.2); }
        100% { transform: translate(-50%, -50%) scale(1); opacity: 1; }
      }
      @keyframes achievementFade {
        0% { opacity: 1; }
        100% { opacity: 0; }
      }
      @keyframes toastIn {
        0% { transform: translate(-50%, 20px); opacity: 0; }
        100% { transform: translate(-50%, 0); opacity: 1; }
      }
      @keyframes toastOut {
        0% { opacity: 1; }
        100% { opacity: 0; }
      }
    `
    document.head.appendChild(style)

    // 武器栏
    this.weaponUI = document.createElement('div')
    this.weaponUI.id = 'weapon-ui'
    this.weaponUI.style.cssText = `
      position: absolute;
      bottom: 100px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 10px;
      background: rgba(0, 0, 0, 0.7);
      padding: 10px 20px;
      border-radius: 10px;
      border: 2px solid #00ffff;
    `
    this.weaponUI.innerHTML = this.getWeaponHTML()
    ui.appendChild(this.weaponUI)

    // 技能栏
    this.skillUI = document.createElement('div')
    this.skillUI.id = 'skill-ui'
    this.skillUI.style.cssText = `
      position: absolute;
      bottom: 160px;
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      gap: 15px;
      background: rgba(0, 0, 0, 0.7);
      padding: 10px 20px;
      border-radius: 10px;
      border: 2px solid #ff00ff;
    `
    this.skillUI.innerHTML = this.getSkillHTML()
    ui.appendChild(this.skillUI)

    // 任务面板
    this.questUI = document.createElement('div')
    this.questUI.id = 'quest-ui'
    this.questUI.style.cssText = `
      position: absolute;
      top: 150px;
      right: 20px;
      width: 220px;
      background: rgba(0, 0, 0, 0.7);
      padding: 15px;
      border-radius: 10px;
      border: 2px solid #ffd700;
    `
    this.questUI.innerHTML = this.getQuestHTML()
    ui.appendChild(this.questUI)

    // 小地图
    this.miniMap = document.createElement('div')
    this.miniMap.style.cssText = `
      position: absolute;
      top: 150px;
      right: 20px;
      width: 150px;
      height: 150px;
      background: rgba(0, 0, 0, 0.7);
      border: 2px solid #00ffff;
      border-radius: 50%;
      overflow: hidden;
      box-shadow: 0 0 20px rgba(0, 255, 255, 0.3);
    `
    const miniMapCanvas = document.createElement('canvas')
    miniMapCanvas.width = 150
    miniMapCanvas.height = 150
    this.miniMap.appendChild(miniMapCanvas)
    this.miniMapCtx = miniMapCanvas.getContext('2d')!
    ui.appendChild(this.miniMap)

    // 成就面板
    this.createAchievementPanel()

    // Boss血条
    this.bossHPBar = document.createElement('div')
    this.bossHPBar.id = 'boss-hp-bar'
    this.bossHPBar.style.cssText = `
      position: absolute;
      top: 100px;
      left: 50%;
      transform: translateX(-50%);
      width: 500px;
      height: 30px;
      background: rgba(0, 0, 0, 0.8);
      border: 2px solid #ff0000;
      border-radius: 15px;
      display: none;
      overflow: hidden;
      box-shadow: 0 0 20px rgba(255, 0, 0, 0.5);
    `
    this.bossHPBar.innerHTML = `
      <div id="boss-hp-fill" style="width: 100%; height: 100%; background: linear-gradient(90deg, #ff0000, #ff6600); transition: width 0.3s ease-out;"></div>
      <div id="boss-hp-flash" style="position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: white; opacity: 0; pointer-events: none;"></div>
    `
    ui.appendChild(this.bossHPBar)

    this.bossNameDisplay = document.createElement('div')
    this.bossNameDisplay.id = 'boss-name'
    this.bossNameDisplay.style.cssText = `
      position: absolute;
      top: 75px;
      left: 50%;
      transform: translateX(-50%);
      color: #ff0000;
      font-size: 24px;
      font-weight: bold;
      text-shadow: 0 0 10px #ff0000, 0 0 20px #ff0000;
      display: none;
      letter-spacing: 3px;
    `
    ui.appendChild(this.bossNameDisplay)

    // 暂停菜单
    this.pauseMenu = document.createElement('div')
    this.pauseMenu.id = 'pause-menu'
    this.pauseMenu.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.85);
      display: none;
      justify-content: center;
      align-items: center;
      flex-direction: column;
      z-index: 10000;
    `
    this.pauseMenu.innerHTML = `
      <div style="color: #00ffff; font-size: 48px; font-weight: bold; margin-bottom: 40px; text-shadow: 0 0 20px #00ffff;">⏸️ 暂停</div>
      <button id="resume-btn" style="
        background: rgba(0, 255, 255, 0.2);
        border: 2px solid #00ffff;
        color: #00ffff;
        padding: 15px 40px;
        font-size: 20px;
        cursor: pointer;
        border-radius: 10px;
        margin: 10px;
        transition: all 0.3s;
        font-family: 'Orbitron', sans-serif;
      ">继续游戏</button>
      <button id="restart-btn" style="
        background: rgba(255, 102, 0, 0.2);
        border: 2px solid #ff6600;
        color: #ff6600;
        padding: 15px 40px;
        font-size: 20px;
        cursor: pointer;
        border-radius: 10px;
        margin: 10px;
        transition: all 0.3s;
        font-family: 'Orbitron', sans-serif;
      ">重新开始</button>
      <div style="color: #888; font-size: 14px; margin-top: 30px;">按 ESC 继续游戏</div>
    `
    document.body.appendChild(this.pauseMenu)

    // 暂停菜单按钮事件
    setTimeout(() => {
      const resumeBtn = document.getElementById('resume-btn')
      const restartBtn = document.getElementById('restart-btn')
      if (resumeBtn) {
        resumeBtn.addEventListener('click', () => this.togglePause())
        resumeBtn.addEventListener('mouseover', () => { resumeBtn.style.background = 'rgba(0, 255, 255, 0.4)' })
        resumeBtn.addEventListener('mouseout', () => { resumeBtn.style.background = 'rgba(0, 255, 255, 0.2)' })
      }
      if (restartBtn) {
        restartBtn.addEventListener('click', () => location.reload())
        restartBtn.addEventListener('mouseover', () => { restartBtn.style.background = 'rgba(255, 102, 0, 0.4)' })
        restartBtn.addEventListener('mouseout', () => { restartBtn.style.background = 'rgba(255, 102, 0, 0.2)' })
      }
    }, 100)

    document.body.appendChild(ui)

    // 显示攻击提示
    setTimeout(() => {
      const hint = document.getElementById('attack-hint')
      if (hint) {
        hint.style.opacity = '1'
        setTimeout(() => { hint.style.opacity = '0' }, 4000)
      }
    }, 3000)

    // 显示动态提示
    this.showContextualHint()
  }

  private showContextualHint(): void {
    const hints = [
      { condition: () => this.enemyKillCount === 0, text: '寻找敌人开始战斗', duration: 5000 },
      { condition: () => this.coinsCollected > 0 && this.enemyKillCount < 3, text: '击败敌人获得更多分数', duration: 5000 },
      { condition: () => this.playerState.level >= 2, text: '使用 F1-F4 释放技能', duration: 6000 },
      { condition: () => this.enemyKillCount >= 5, text: '挑战 Boss 获得大奖！', duration: 5000 }
    ]

    const checkHints = () => {
      for (const hint of hints) {
        if (hint.condition() && Math.random() < 0.01) {
          this.showToast(hint.text, 3000)
          break
        }
      }
      if (this.enemyKillCount < 10 || this.playerState.score < 500) {
        setTimeout(checkHints, 2000)
      }
    }
    setTimeout(checkHints, 10000)
  }

  private showToast(message: string, duration: number): void {
    const toast = document.createElement('div')
    toast.style.cssText = `
      position: absolute;
      bottom: 120px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(0, 0, 0, 0.8);
      border: 1px solid #00ffff;
      border-radius: 20px;
      padding: 10px 20px;
      color: #00ffff;
      font-size: 14px;
      animation: toastIn 0.3s ease-out, toastOut 0.3s ease-in ${(duration / 1000 - 0.3)}s forwards;
      pointer-events: none;
      white-space: nowrap;
    `
    toast.textContent = message
    document.getElementById('game-ui')?.appendChild(toast)
    setTimeout(() => toast.remove(), duration)
  }

  private getWeaponHTML(): string {
    let html = '<div style="color: #fff; font-size: 14px; margin-right: 10px;">武器:</div>'
    for (let i = 0; i < WEAPONS.length; i++) {
      const weapon = WEAPONS[i]
      const color = i === this.currentWeapon ? '#00ffff' : '#666'
      html += `
        <div class="weapon-slot" data-index="${i}" style="
          width: 50px;
          height: 50px;
          background: rgba(0,0,0,0.5);
          border: 2px solid ${color};
          border-radius: 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.2s;
        ">
          <span style="color: ${weapon.color}; font-size: 20px;">⚔</span>
          <span style="color: #aaa; font-size: 10px;">${i + 1}</span>
        </div>
      `
    }
    return html
  }

  private getSkillHTML(): string {
    let html = '<div style="color: #fff; font-size: 14px; margin-right: 10px;">技能:</div>'
    for (let i = 0; i < this.skills.length; i++) {
      const skill = this.skills[i]
      const now = Date.now() / 1000
      const cooldown = Math.max(0, skill.cooldown - (now - skill.lastUsed))
      const ready = cooldown <= 0
      const color = ready ? '#ff00ff' : '#666'
      html += `
        <div class="skill-slot" data-index="${i}" style="
          width: 55px;
          height: 55px;
          background: rgba(0,0,0,0.5);
          border: 2px solid ${color};
          border-radius: 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          position: relative;
          ${!ready ? 'opacity: 0.7;' : ''}
        ">
          <span style="font-size: 20px;">${skill.icon}</span>
          <span style="color: #aaa; font-size: 9px;">F${i + 1}</span>
          ${!ready ? `<div style="position: absolute; bottom: 0; left: 0; width: 100%; height: ${(cooldown / skill.cooldown) * 100}%; background: rgba(0,0,0,0.6);"></div>` : ''}
        </div>
      `
    }
    return html
  }

  private getQuestHTML(): string {
    let html = '<div style="color: #ffd700; font-size: 16px; font-weight: bold; margin-bottom: 10px;">📋 任务</div>'
    for (const quest of this.quests) {
      if (quest.completed) continue
      const progress = Math.min(100, (quest.progress / quest.target) * 100)
      const icon = quest.type === 'kill' ? '⚔️' : (quest.type === 'collect' ? '💎' : (quest.type === 'boss' ? '👹' : '🗺️'))
      html += `
        <div style="background: rgba(255,255,255,0.1); padding: 8px; border-radius: 5px; margin-bottom: 8px; border-left: 3px solid #ffd700;">
          <div style="display: flex; align-items: center; gap: 5px;">
            <span style="font-size: 14px;">${icon}</span>
            <div style="color: #fff; font-size: 12px; font-weight: bold;">${quest.name}</div>
          </div>
          <div style="color: #aaa; font-size: 10px;">${quest.description}</div>
          <div style="width: 100%; height: 6px; background: #333; border-radius: 3px; margin-top: 5px; overflow: hidden;">
            <div class="quest-progress" style="width: ${progress}%; height: 100%; background: linear-gradient(90deg, #ffd700, #ffaa00); transition: width 0.3s ease-out; border-radius: 3px;"></div>
          </div>
          <div style="display: flex; justify-content: space-between; margin-top: 3px;">
            <span style="color: #888; font-size: 9px;">${quest.progress}/${quest.target}</span>
            <span style="color: #ffd700; font-size: 9px;">+${quest.reward}</span>
          </div>
        </div>
      `
    }
    return html
  }

  private updateWeaponUI(): void {
    if (this.weaponUI) {
      this.weaponUI.innerHTML = this.getWeaponHTML()
    }
  }

  private updateSkillUI(): void {
    if (this.skillUI) {
      this.skillUI.innerHTML = this.getSkillHTML()
    }
  }

  private updateQuestUI(): void {
    if (this.questUI) {
      this.questUI.innerHTML = this.getQuestHTML()
    }
  }

  private updateUI(): void {
    const hpFill = document.getElementById('hp-fill')
    const hpText = document.getElementById('hp-text')
    const hpContainer = hpFill?.parentElement
    const scoreEl = document.getElementById('score')
    const levelEl = document.getElementById('level')
    const expFill = document.getElementById('exp-fill')
    const expText = document.getElementById('exp-text')

    const hpPercent = (this.playerState.hp / this.playerState.maxHp) * 100
    if (hpFill) {
      hpFill.style.width = `${hpPercent}%`
      // 受伤闪烁效果
      if (hpPercent < this.lastHpPercent - 5 && hpPercent > 0) {
        hpFill.style.filter = 'brightness(2)'
        setTimeout(() => {
          if (hpFill) hpFill.style.filter = 'brightness(1)'
        }, 100)
      }
    }
    if (hpText) hpText.textContent = `${Math.floor(this.playerState.hp)}/${this.playerState.maxHp}`
    if (scoreEl) scoreEl.textContent = this.playerState.score.toString()
    if (levelEl) levelEl.textContent = this.playerState.level.toString()
    if (expFill) expFill.style.width = `${(this.playerState.exp / this.playerState.expToNext) * 100}%`
    if (expText) expText.textContent = `${this.playerState.exp}/${this.playerState.expToNext}`

    this.lastHpPercent = hpPercent
  }

  private updatePlayer(delta: number): void {
    // 冲刺冷却
    if (this.playerState.dashCooldown > 0) {
      this.playerState.dashCooldown -= delta
    }

    // 冲刺状态
    this.playerState.isSprinting = this.keys.has('shift')

    const speed = this.playerState.isSprinting ? CONFIG.player.sprintSpeed : CONFIG.player.speed

    const cameraDirection = new THREE.Vector3()
    this.camera.getWorldDirection(cameraDirection)
    cameraDirection.y = 0
    cameraDirection.normalize()

    const right = new THREE.Vector3()
    right.crossVectors(cameraDirection, new THREE.Vector3(0, 1, 0))

    const moveDir = new THREE.Vector3()
    if (this.keys.has('w')) moveDir.add(cameraDirection)
    if (this.keys.has('s')) moveDir.sub(cameraDirection)
    if (this.keys.has('a')) moveDir.sub(right)
    if (this.keys.has('d')) moveDir.add(right)

    if (moveDir.length() > 0) {
      moveDir.normalize()
      this.playerBody.velocity.x = moveDir.x * speed
      this.playerBody.velocity.z = moveDir.z * speed
    } else {
      this.playerBody.velocity.x *= 0.88
      this.playerBody.velocity.z *= 0.88
    }

    const pos = this.playerBody.position
    const limit = CONFIG.world.size / 2 - 3
    if (pos.x > limit) { pos.x = limit; this.playerBody.velocity.x = 0 }
    if (pos.x < -limit) { pos.x = -limit; this.playerBody.velocity.x = 0 }
    if (pos.z > limit) { pos.z = limit; this.playerBody.velocity.z = 0 }
    if (pos.z < -limit) { pos.z = -limit; this.playerBody.velocity.z = 0 }

    this.playerMesh.position.set(pos.x, pos.y - CONFIG.player.radius, pos.z)

    // 玩家朝向移动方向
    if (moveDir.length() > 0) {
      const angle = Math.atan2(moveDir.x, moveDir.z)
      this.playerMesh.rotation.y = angle
    }

    // 动画
    const time = Date.now() * 0.001

    // 核心脉冲
    const core = this.playerMesh.children.find(c => c.name === 'core')
    if (core) {
      core.rotation.y += delta * 3
      core.rotation.x += delta * 2
    }

    // 翅膀摆动
    const leftWing = this.playerMesh.children.find(c => c.name === 'leftWing')
    const rightWing = this.playerMesh.children.find(c => c.name === 'rightWing')
    if (leftWing && rightWing) {
      const wingAngle = Math.sin(time * 4) * 0.15
      leftWing.rotation.z = wingAngle
      rightWing.rotation.z = -wingAngle
    }

    // 推进器
    const leftThruster = this.playerMesh.children.find(c => c.name === 'leftThruster') as THREE.Mesh | undefined
    const rightThruster = this.playerMesh.children.find(c => c.name === 'rightThruster') as THREE.Mesh | undefined
    if (leftThruster && rightThruster) {
      const thrusterScale = this.isGrounded ? 0.5 : 1 + Math.sin(time * 20) * 0.3
      leftThruster.scale.y = thrusterScale
      rightThruster.scale.y = thrusterScale
      ;(leftThruster.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.random() * 0.5
      ;(rightThruster.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.random() * 0.5
    }

    this.isGrounded = pos.y <= CONFIG.player.height + 0.1
  }

  private updateCamera(): void {
    const playerPos = this.playerMesh.position.clone()
    playerPos.y += 2.2

    const cameraOffset = new THREE.Vector3(0, 3.5, 10)
    cameraOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.cameraRotation.y)

    const targetPos = playerPos.clone().add(cameraOffset)
    this.camera.position.lerp(targetPos, 0.1)

    const lookAt = playerPos.clone()
    const lookOffset = new THREE.Vector3(0, 0.8, 0)
    lookOffset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.cameraRotation.y)
    lookAt.add(lookOffset)

    this.camera.lookAt(lookAt)
  }

  private updateCollectibles(delta: number): void {
    const playerPos = this.playerMesh.position
    const time = Date.now() * 0.001
    const toRemove: number[] = []

    for (let i = 0; i < this.collectibles.length; i++) {
      const item = this.collectibles[i]
      if (!item) continue

      // 动画
      if (item.userData.type === 'coin') {
        item.rotation.z += delta * 3
      } else {
        item.rotation.y += delta * 2
        item.position.y = item.userData.baseY + Math.sin(time * 2 + i) * 0.3
      }

      // 收集检测
      const dist = playerPos.distanceTo(item.position)
      if (dist < 2) {
        if (item.userData.type === 'health') {
          this.playerState.hp = Math.min(this.playerState.maxHp, this.playerState.hp + item.userData.value)
          this.showCollectHint('+' + item.userData.value + ' HP', '#00ff00')
        } else if (item.userData.type === 'coin') {
          this.playerState.score += item.userData.value
          this.coinsCollected++
          this.updateQuestProgress('collect', 'coin')
          this.showCollectHint('+' + item.userData.value, '#ffd700')
        } else if (item.userData.type === 'crystal') {
          this.playerState.score += item.userData.value
          this.playerState.exp += 5
          this.crystalsCollected++
          this.updateQuestProgress('collect', 'crystal')
          this.checkLevelUp()
          this.showCollectHint('+5 EXP', '#00ffff')
        }

        // 特效
        this.createCollectEffect(item.position.clone())

        toRemove.push(i)
      }
    }

    for (let i = toRemove.length - 1; i >= 0; i--) {
      const idx = toRemove[i]
      const item = this.collectibles[idx]
      if (item) {
        this.scene.remove(item)
        item.geometry.dispose()
        if (item.material instanceof THREE.Material) item.material.dispose()
      }
      this.collectibles.splice(idx, 1)
    }

    if (toRemove.length > 0) this.updateUI()
  }

  private createCollectEffect(position: THREE.Vector3): void {
    const count = 10
    const geometry = new THREE.BufferGeometry()
    const positions = new Float32Array(count * 3)

    for (let i = 0; i < count; i++) {
      positions[i * 3] = position.x
      positions[i * 3 + 1] = position.y
      positions[i * 3 + 2] = position.z
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))

    const material = new THREE.PointsMaterial({
      color: CONFIG.colors.collectible,
      size: 0.4,
      transparent: true,
      opacity: 1
    })

    const points = new THREE.Points(geometry, material)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i++) {
      velocities.push(new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 8 + 2,
        (Math.random() - 0.5) * 8
      ))
    }

    this.scene.add(points)
    this.collectParticleSystems.push({ mesh: points, velocities, life: 0.8 })
  }

  private updateEnemies(delta: number): void {
    const time = Date.now() * 0.001
    const playerPos = this.playerMesh.position

    for (const enemy of this.enemies) {
      // 动画
      enemy.mesh.rotation.y += delta * 2
      enemy.mesh.children.forEach((child, idx) => {
        if (idx < 2 && child instanceof THREE.Mesh) {
          child.rotation.z += delta * (idx === 0 ? 3 : -3)
        }
      })

      // 悬浮
      enemy.mesh.position.y = 2.5 + Math.sin(time * 2 + enemy.phase) * 0.4

      // AI - 追击玩家
      const toPlayer = new THREE.Vector3().subVectors(playerPos, enemy.mesh.position)
      const distToPlayer = toPlayer.length()

      if (distToPlayer < 40 && distToPlayer > 5) {
        toPlayer.normalize()
        enemy.mesh.position.x += toPlayer.x * enemy.speed * delta
        enemy.mesh.position.z += toPlayer.z * enemy.speed * delta

        // 朝向玩家
        enemy.mesh.lookAt(playerPos.x, enemy.mesh.position.y, playerPos.z)
      } else {
        // 巡逻
        const angle = time * 0.5 + enemy.phase
        const radius = 8
        const targetX = enemy.originX + Math.cos(angle) * radius
        const targetZ = enemy.originZ + Math.sin(angle) * radius
        enemy.mesh.position.x += (targetX - enemy.mesh.position.x) * delta * 0.5
        enemy.mesh.position.z += (targetZ - enemy.mesh.position.z) * delta * 0.5
      }

      // 攻击玩家
      if (distToPlayer < 2.5) {
        enemy.attackCooldown -= delta
        if (enemy.attackCooldown <= 0) {
          this.playerState.hp -= enemy.type === 'elite' ? 15 : 8
          enemy.attackCooldown = 1

          // 受伤特效
          this.createHitEffect(playerPos.clone())
          this.showHitEffect()

          if (this.playerState.hp <= 0) {
            this.playerState.hp = this.playerState.maxHp
            this.playerState.score = Math.max(0, this.playerState.score - 50)
            this.playerBody.position.set(0, CONFIG.player.height, 0)
            this.playerBody.velocity.set(0, 0, 0)
          }

          this.updateUI()
        }
      }
    }
  }

  private updateParticles(delta: number): void {
    // 环境粒子
    const positions = this.particles.geometry.attributes.position.array as Float32Array
    for (let j = 0; j < positions.length; j += 3) {
      positions[j + 1] += delta * 0.25
      if (positions[j + 1] > 32) {
        positions[j + 1] = 2
      }
    }
    this.particles.geometry.attributes.position.needsUpdate = true

    // 特效粒子
    for (let i = this.collectParticleSystems.length - 1; i >= 0; i--) {
      const system = this.collectParticleSystems[i]
      const pos = system.mesh.geometry.attributes.position.array as Float32Array

      for (let j = 0; j < system.velocities.length; j++) {
        pos[j * 3] += system.velocities[j].x * delta
        pos[j * 3 + 1] += system.velocities[j].y * delta
        pos[j * 3 + 2] += system.velocities[j].z * delta
        system.velocities[j].y -= 12 * delta
      }

      system.life -= delta * 1.5
      ;(system.mesh.material as THREE.PointsMaterial).opacity = Math.max(0, system.life)
      system.mesh.geometry.attributes.position.needsUpdate = true

      if (system.life <= 0) {
        this.scene.remove(system.mesh)
        system.mesh.geometry.dispose()
        ;(system.mesh.material as THREE.Material).dispose()
        this.collectParticleSystems.splice(i, 1)
      }
    }
  }

  private animate(): void {
    requestAnimationFrame(() => this.animate())

    // 暂停时不更新游戏逻辑
    if (this.isPaused) {
      return
    }

    const delta = Math.min(this.clock.getDelta(), 0.1)

    this.world.step(1 / 60, delta, 3)

    this.updatePlayer(delta)
    this.updateCamera()
    this.updateCollectibles(delta)
    this.updateEnemies(delta)
    this.updateParticles(delta)
    this.updateProjectiles(delta)
    this.updateSkills(delta)
    this.updateDamageNumbers(delta)
    this.updateLowHpWarning()
    this.updateMiniMap()

    // 成就检查
    this.achievementCheckTimer += delta
    if (this.achievementCheckTimer >= 1) {
      this.achievementCheckTimer = 0
      this.checkAchievements()
    }

    // Boss系统更新
    this.checkBossRoom()
    if (this.boss) {
      this.updateBoss(delta)
    }

    this.renderer.render(this.scene, this.camera)
  }
}

interface Enemy {
  mesh: THREE.Group
  hp: number
  maxHp: number
  speed: number
  originX: number
  originZ: number
  phase: number
  type: 'normal' | 'elite'
  attackCooldown: number
}

interface Projectile {
  mesh: THREE.Mesh
  velocity: THREE.Vector3
  life: number
}

new Game()
