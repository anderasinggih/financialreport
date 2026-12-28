"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { APPLE_EASE, APPLE_EXIT_EASE } from "@/components/MotionPrimitives"
import { cn } from "cn"

function createGlowTexture(innerHex: string, midHex: string) {
  const size = 256
  const canvas = document.createElement("canvas")
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext("2d")
  if (!ctx) return null

  const c = size / 2
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c)
  grad.addColorStop(0, innerHex)
  grad.addColorStop(0.18, midHex)
  grad.addColorStop(0.5, "rgba(0,0,0,0.08)")
  grad.addColorStop(1, "rgba(0,0,0,0)")
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)

  // Subtle horizontal anamorphic headlight streak for "silau" camera flare
  ctx.globalCompositeOperation = "lighter"
  const streak = ctx.createLinearGradient(0, c, size, c)
  streak.addColorStop(0, "rgba(0,0,0,0)")
  streak.addColorStop(0.35, midHex)
  streak.addColorStop(0.5, innerHex)
  streak.addColorStop(0.65, midHex)
  streak.addColorStop(1, "rgba(0,0,0,0)")
  ctx.fillStyle = streak
  ctx.fillRect(0, c - 3, size, 6)

  return canvas
}

interface LightMatEntry {
  mat: import("three").MeshStandardMaterial
  kind: "head" | "brake" | "accent" | "screen" | "flash"
  origColor: import("three").Color
  origEmissive: import("three").Color
  origIntensity: number
}

export function BmwShowroom3D({
  isDark = false,
  modelUrl = "/models/2018_bmw_m5_f90.glb",
  mode = "car",
  spinning = true,
  lightsOn = true,
  className,
}: {
  isDark?: boolean
  modelUrl?: string
  mode?: "car" | "product"
  spinning?: boolean
  lightsOn?: boolean
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [progress, setProgress] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const spinningRef = useRef(spinning)
  const lightsOnRef = useRef(lightsOn)
  const applyLightsRef = useRef<((enabled: boolean) => void) | null>(null)
  const resumeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    spinningRef.current = spinning
  }, [spinning])

  useEffect(() => {
    lightsOnRef.current = lightsOn
    applyLightsRef.current?.(lightsOn)
  }, [lightsOn])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    let animId = 0
    let resizeObserver: ResizeObserver | null = null
    let cleanupRenderer: (() => void) | null = null
    const isCar = mode === "car"

    async function init() {
      try {
        const [
          THREE,
          { GLTFLoader },
          { OrbitControls },
          { RoomEnvironment },
          { EffectComposer },
          { RenderPass },
          { UnrealBloomPass },
          { OutputPass },
        ] = await Promise.all([
          import("three"),
          import("three/examples/jsm/loaders/GLTFLoader.js"),
          import("three/examples/jsm/controls/OrbitControls.js"),
          import("three/examples/jsm/environments/RoomEnvironment.js"),
          import("three/examples/jsm/postprocessing/EffectComposer.js"),
          import("three/examples/jsm/postprocessing/RenderPass.js"),
          import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
          import("three/examples/jsm/postprocessing/OutputPass.js"),
        ])

        if (disposed || !container) return

        const width = Math.max(container.clientWidth, 320)
        const height = Math.max(container.clientHeight, 320)

        const scene = new THREE.Scene()
        if (isDark) {
          scene.background = new THREE.Color(0x0a0a0a)
        }

        const camera = new THREE.PerspectiveCamera(
          isCar ? 35 : 32,
          width / height,
          0.1,
          100
        )
        const startPos = isCar
          ? new THREE.Vector3(7.6, 2.55, 8.2)
          : new THREE.Vector3(3.6, 2.1, 5.8)
        const heroPos = isCar
          ? new THREE.Vector3(5.1, 1.62, 5.75)
          : new THREE.Vector3(2.15, 1.52, 4.35)
        camera.position.copy(startPos)

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: !isDark,
          powerPreference: "high-performance",
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = isDark ? (isCar ? 1.0 : 1.06) : 1.02
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        renderer.domElement.style.width = "100%"
        renderer.domElement.style.height = "100%"
        renderer.domElement.style.display = "block"
        container.appendChild(renderer.domElement)

        // Selective HDR Bloom composer for Dark Mode car showroom
        let composer: import("three/examples/jsm/postprocessing/EffectComposer.js").EffectComposer | null =
          null
        let bloomPass: import("three/examples/jsm/postprocessing/UnrealBloomPass.js").UnrealBloomPass | null =
          null
        if (isDark) {
          composer = new EffectComposer(renderer)
          composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
          composer.setSize(width, height)
          composer.addPass(new RenderPass(scene, camera))
          bloomPass = new UnrealBloomPass(
            new THREE.Vector2(width, height),
            isCar ? 0.9 : 0.42,
            0.55,
            isCar ? 0.92 : 1.08
          )
          composer.addPass(bloomPass)
          composer.addPass(new OutputPass())
        }

        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex
        scene.environmentIntensity = isDark
          ? isCar
            ? 0.48
            : 0.78
          : isCar
          ? 0.68
          : 0.85

        // Soft studio lighting
        const hemi = new THREE.HemisphereLight(
          0xf8fafc,
          isDark ? 0x111113 : 0xd4d4d8,
          isDark ? (isCar ? 0.4 : 0.55) : 0.65
        )
        scene.add(hemi)

        const overheadSpot = new THREE.SpotLight(
          0xffffff,
          isDark ? (isCar ? 55 : 40) : 48,
          24,
          Math.PI / 4.2,
          0.95,
          1.4
        )
        overheadSpot.position.set(1.5, 9.5, 2.5)
        overheadSpot.castShadow = true
        overheadSpot.shadow.mapSize.set(1024, 1024)
        overheadSpot.shadow.camera.near = 2
        overheadSpot.shadow.camera.far = 20
        overheadSpot.shadow.bias = -0.0005
        scene.add(overheadSpot)

        const keyLight = new THREE.DirectionalLight(
          0xffffff,
          isDark ? (isCar ? 1.0 : 1.2) : 0.95
        )
        keyLight.position.set(5.5, 4.5, 6.5)
        scene.add(keyLight)

        const rimLight = new THREE.DirectionalLight(
          0xe2e8f0,
          isDark ? (isCar ? 0.85 : 1.15) : 0.5
        )
        rimLight.position.set(-6.0, 3.0, -5.5)
        scene.add(rimLight)

        // Floor plane + calibrated turntable ring
        const floorGeo = new THREE.CircleGeometry(12, 96)
        const floorMat = isDark
          ? new THREE.MeshStandardMaterial({
              color: 0x0b0b0d,
              roughness: 0.42,
              metalness: 0.22,
            })
          : new THREE.ShadowMaterial({ opacity: 0.18 })
        const floorMesh = new THREE.Mesh(floorGeo, floorMat)
        floorMesh.rotation.x = -Math.PI / 2
        floorMesh.position.y = 0
        floorMesh.receiveShadow = true
        scene.add(floorMesh)

        const ringRadius = isCar ? 2.96 : 1.38
        const ringGeo = new THREE.RingGeometry(ringRadius, ringRadius + 0.022, 128)
        const ringMat = new THREE.MeshBasicMaterial({
          color: isDark ? 0xffffff : 0x18181b,
          transparent: true,
          opacity: isDark ? 0.16 : 0.11,
          side: THREE.DoubleSide,
        })
        const ring = new THREE.Mesh(ringGeo, ringMat)
        ring.rotation.x = -Math.PI / 2
        ring.position.y = 0.004
        scene.add(ring)

        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.dampingFactor = 0.055
        controls.enablePan = false
        controls.enableZoom = false
        controls.target.set(0, isCar ? 0.42 : 1.32, 0)
        controls.minPolarAngle = isCar ? Math.PI * 0.18 : Math.PI * 0.2
        controls.maxPolarAngle = isCar ? Math.PI * 0.48 : Math.PI * 0.58
        controls.autoRotate = spinningRef.current
        controls.autoRotateSpeed = isCar ? 0.85 : 1.15

        let userInteracting = false
        let introStartMs: number | null = null
        let introDone = false

        const onStartDrag = () => {
          userInteracting = true
          introDone = true
          if (resumeTimerRef.current !== null) {
            window.clearTimeout(resumeTimerRef.current)
            resumeTimerRef.current = null
          }
        }
        const onEndDrag = () => {
          userInteracting = false
          if (resumeTimerRef.current !== null) {
            window.clearTimeout(resumeTimerRef.current)
          }
          resumeTimerRef.current = window.setTimeout(() => {
            if (!disposed) controls.autoRotate = spinningRef.current
          }, 2200)
        }
        controls.addEventListener("start", onStartDrag)
        controls.addEventListener("end", onEndDrag)

        const lightRigGroup = new THREE.Group()
        scene.add(lightRigGroup)

        const lightEntries: LightMatEntry[] = []
        const seenMaterials = new Set<string>()
        const flareSprites: import("three").Sprite[] = []
        const beamLights: (import("three").SpotLight | import("three").PointLight)[] = []
        const flareTextures: import("three").Texture[] = []

        const loader = new GLTFLoader()
        loader.load(
          modelUrl,
          (gltf) => {
            if (disposed) return
            const root = gltf.scene
            root.updateMatrixWorld(true)

            const bodyBox = new THREE.Box3()
            const meshBox = new THREE.Box3()
            const meshSize = new THREE.Vector3()

            root.traverse((node) => {
              if ((node as { isMesh?: boolean }).isMesh) {
                const mesh = node as import("three").Mesh
                mesh.castShadow = true
                mesh.receiveShadow = true
                mesh.geometry.computeBoundingBox()
                if (mesh.geometry.boundingBox) {
                  meshBox
                    .copy(mesh.geometry.boundingBox)
                    .applyMatrix4(mesh.matrixWorld)
                  meshBox.getSize(meshSize)
                  if (!isCar) {
                    bodyBox.union(meshBox)
                  } else if (
                    Math.max(
                      Math.abs(meshBox.min.x),
                      Math.abs(meshBox.max.x),
                      Math.abs(meshBox.min.z),
                      Math.abs(meshBox.max.z)
                    ) < 4.0 &&
                    Math.max(meshSize.x, meshSize.y, meshSize.z) < 6.0
                  ) {
                    bodyBox.union(meshBox)
                  }
                }
              }
            })

            if (bodyBox.isEmpty()) bodyBox.setFromObject(root)

            const rawSize = new THREE.Vector3()
            bodyBox.getSize(rawSize)
            const maxHoriz = Math.max(rawSize.x, rawSize.z) || 1
            const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1
            const scale = isCar ? 4.6 / maxHoriz : 2.35 / maxDim

            const rawCenter = new THREE.Vector3()
            bodyBox.getCenter(rawCenter)

            const pivot = new THREE.Group()
            root.scale.setScalar(scale)
            root.position.set(
              -rawCenter.x * scale,
              -bodyBox.min.y * scale + (isCar ? 0 : 0.16),
              -rawCenter.z * scale
            )
            pivot.add(root)
            scene.add(pivot)
            pivot.updateMatrixWorld(true)

            const splitClusterCenters = (
              mesh: import("three").Mesh
            ): [import("three").Vector3, import("three").Vector3] | null => {
              const posAttr = mesh.geometry.getAttribute("position")
              if (!posAttr) return null
              const leftSum = new THREE.Vector3()
              const rightSum = new THREE.Vector3()
              let leftCount = 0
              let rightCount = 0
              const v = new THREE.Vector3()
              for (let i = 0; i < posAttr.count; i++) {
                v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld)
                if (v.x < 0) {
                  leftSum.add(v)
                  leftCount++
                } else {
                  rightSum.add(v)
                  rightCount++
                }
              }
              if (!leftCount || !rightCount) return null
              return [
                leftSum.divideScalar(leftCount),
                rightSum.divideScalar(rightCount),
              ]
            }

            let headClusters: [import("three").Vector3, import("three").Vector3] | null =
              null
            let tailClusters: [import("three").Vector3, import("three").Vector3] | null =
              null

            root.traverse((node) => {
              if (!(node as { isMesh?: boolean }).isMesh) return
              const mesh = node as import("three").Mesh
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]

              for (const rawMat of mats) {
                if (!rawMat || !("emissive" in rawMat)) continue
                const mat = rawMat as import("three").MeshStandardMaterial
                const matName = mat.name || ""

                if (isCar) {
                  if (
                    matName === "BMW_M5CompetitionReward_2019LightEmissiveA_Material" &&
                    !headClusters
                  ) {
                    headClusters = splitClusterCenters(mesh)
                  }
                  if (matName === "reartail" && !tailClusters) {
                    tailClusters = splitClusterCenters(mesh)
                  }
                }

                if (seenMaterials.has(mat.uuid)) continue

                let kind: LightMatEntry["kind"] | null = null
                if (isCar) {
                  if (
                    matName === "BMW_M5CompetitionReward_2019LightEmissiveA_Material" ||
                    matName === "material_95"
                  ) {
                    kind = "head"
                  } else if (
                    matName === "reartail" ||
                    matName === "rearligh3" ||
                    matName === "rearred" ||
                    matName === "redg"
                  ) {
                    kind = "brake"
                  } else if (matName === "blinkerfront") {
                    kind = "accent"
                  }
                } else {
                  if (matName === "COLOUR_Black_Screen") {
                    kind = "screen"
                  } else if (matName === "BASE_Flash_Light") {
                    kind = "flash"
                  }
                }

                if (kind) {
                  seenMaterials.add(mat.uuid)
                  lightEntries.push({
                    mat,
                    kind,
                    origColor: mat.color.clone(),
                    origEmissive: mat.emissive.clone(),
                    origIntensity: mat.emissiveIntensity ?? 1,
                  })
                }
              }
            })

            if (isCar) {
              const headCanvas = createGlowTexture(
                "rgba(255,255,255,1)",
                "rgba(215,236,255,0.85)"
              )
              const brakeCanvas = createGlowTexture(
                "rgba(255,140,140,0.95)",
                "rgba(255,20,35,0.78)"
              )
              const headTex = headCanvas ? new THREE.CanvasTexture(headCanvas) : null
              const brakeTex = brakeCanvas ? new THREE.CanvasTexture(brakeCanvas) : null
              if (headTex) flareTextures.push(headTex)
              if (brakeTex) flareTextures.push(brakeTex)

              const fallbackFront: [import("three").Vector3, import("three").Vector3] = [
                new THREE.Vector3(-0.62, 0.68, 2.02),
                new THREE.Vector3(0.62, 0.68, 2.02),
              ]
              const fallbackRear: [import("three").Vector3, import("three").Vector3] = [
                new THREE.Vector3(-0.64, 0.84, -2.06),
                new THREE.Vector3(0.64, 0.84, -2.06),
              ]

              const heads = headClusters || fallbackFront
              const tails = tailClusters || fallbackRear

              heads.forEach((pos) => {
                const worldPos = pos.clone().add(new THREE.Vector3(0, 0, 0.08))
                if (headTex) {
                  const sprite = new THREE.Sprite(
                    new THREE.SpriteMaterial({
                      map: headTex,
                      color: 0xf4f9ff,
                      transparent: true,
                      opacity: isDark ? 0.88 : 0.68,
                      blending: THREE.AdditiveBlending,
                      depthWrite: false,
                      depthTest: true,
                    })
                  )
                  sprite.position.copy(worldPos)
                  sprite.scale.set(1.25, 0.72, 1)
                  lightRigGroup.add(sprite)
                  flareSprites.push(sprite)
                }

                const beam = new THREE.SpotLight(
                  0xeef6ff,
                  isDark ? 36 : 18,
                  11,
                  Math.PI / 5.5,
                  0.72,
                  1.45
                )
                beam.position.copy(worldPos)
                beam.target.position.set(pos.x * 1.15, 0.05, pos.z + 5.8)
                lightRigGroup.add(beam)
                lightRigGroup.add(beam.target)
                beamLights.push(beam)
              })

              tails.forEach((pos) => {
                const worldPos = pos.clone().add(new THREE.Vector3(0, 0, -0.07))
                if (brakeTex) {
                  const sprite = new THREE.Sprite(
                    new THREE.SpriteMaterial({
                      map: brakeTex,
                      color: 0xff2233,
                      transparent: true,
                      opacity: isDark ? 0.82 : 0.58,
                      blending: THREE.AdditiveBlending,
                      depthWrite: false,
                      depthTest: true,
                    })
                  )
                  sprite.position.copy(worldPos)
                  sprite.scale.set(1.1, 0.65, 1)
                  lightRigGroup.add(sprite)
                  flareSprites.push(sprite)
                }

                const brakeGlow = new THREE.PointLight(
                  0xff1a2b,
                  isDark ? 7.5 : 3.5,
                  3.6,
                  1.8
                )
                brakeGlow.position.copy(
                  worldPos.clone().add(new THREE.Vector3(0, -0.1, -0.25))
                )
                lightRigGroup.add(brakeGlow)
                beamLights.push(brakeGlow)
              })
            }

            const applyLights = (enabled: boolean) => {
              lightEntries.forEach((entry) => {
                if (!enabled) {
                  if (entry.kind === "screen") {
                    entry.mat.emissiveIntensity = 0.08
                  } else {
                    entry.mat.color.copy(entry.origColor)
                    entry.mat.emissive.copy(entry.origEmissive)
                    entry.mat.emissiveIntensity = entry.origIntensity
                  }
                } else if (entry.kind === "head") {
                  entry.mat.color.setHex(0xffffff)
                  entry.mat.emissive.setHex(0xf0f7ff)
                  entry.mat.emissiveIntensity = isDark ? 7.5 : 8.5
                } else if (entry.kind === "brake") {
                  entry.mat.color.setHex(0xff2030)
                  entry.mat.emissive.setHex(0xff1022)
                  entry.mat.emissiveIntensity = isDark ? 6.2 : 6.8
                } else if (entry.kind === "accent") {
                  entry.mat.emissive.setHex(0xffaa22)
                  entry.mat.emissiveIntensity = 3.2
                } else if (entry.kind === "screen") {
                  entry.mat.emissive.setHex(0xffffff)
                  entry.mat.emissiveIntensity = 1.45
                } else if (entry.kind === "flash") {
                  entry.mat.emissive.setHex(0xfff4d6)
                  entry.mat.emissiveIntensity = 3.2
                }
                entry.mat.needsUpdate = true
              })
              flareSprites.forEach((s) => {
                s.visible = enabled
              })
              beamLights.forEach((l) => {
                l.visible = enabled
              })
            }

            applyLightsRef.current = applyLights
            applyLights(lightsOnRef.current)

            controls.target.set(0, isCar ? 0.42 : 1.32, 0)
            introStartMs = performance.now()
            setProgress(100)
            setReady(true)
          },
          (evt) => {
            if (disposed) return
            if (evt.total > 0) {
              setProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)))
            }
          },
          (err) => {
            if (disposed) return
            setError(err instanceof Error ? err.message : "Failed to load 3D model")
          }
        )

        const renderLoop = (nowMs: number) => {
          if (disposed) return
          animId = window.requestAnimationFrame(renderLoop)

          if (introStartMs !== null && !introDone) {
            const elapsed = Math.min(1, (nowMs - introStartMs) / 1800)
            const eased = 1 - Math.pow(1 - elapsed, 3)
            camera.position.lerpVectors(startPos, heroPos, eased)
            if (elapsed >= 1) introDone = true
          }

          controls.autoRotate = !userInteracting && spinningRef.current
          controls.update()
          if (composer) composer.render()
          else renderer.render(scene, camera)
        }
        animId = window.requestAnimationFrame(renderLoop)

        resizeObserver = new ResizeObserver((entries) => {
          if (disposed) return
          const entry = entries[0]
          if (!entry) return
          const w = Math.max(entry.contentRect.width, 280)
          const h = Math.max(entry.contentRect.height, 280)
          camera.aspect = w / h
          camera.updateProjectionMatrix()
          renderer.setSize(w, h)
          composer?.setSize(w, h)
          bloomPass?.setSize(w, h)
        })
        resizeObserver.observe(container)

        cleanupRenderer = () => {
          applyLightsRef.current = null
          controls.removeEventListener("start", onStartDrag)
          controls.removeEventListener("end", onEndDrag)
          controls.dispose()
          flareTextures.forEach((t) => t.dispose())
          envTex.dispose()
          pmrem.dispose()
          floorGeo.dispose()
          floorMat.dispose()
          ringGeo.dispose()
          ringMat.dispose()
          composer?.dispose()
          renderer.dispose()
          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement)
          }
        }
      } catch (err) {
        if (!disposed) {
          setError(err instanceof Error ? err.message : "WebGL 3D viewer unavailable")
        }
      }
    }

    void init()

    return () => {
      disposed = true
      if (animId) window.cancelAnimationFrame(animId)
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current)
      }
      resizeObserver?.disconnect()
      cleanupRenderer?.()
    }
  }, [isDark, modelUrl, mode])

  return (
    <div
      className={cn(
        "relative flex h-full w-full min-h-[340px] select-none items-center justify-center overflow-hidden",
        className
      )}
    >
      <div
        ref={containerRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label={
          mode === "car"
            ? "Interactive 3D BMW F90 Showroom"
            : "Interactive 3D iPhone 18 Pro Showroom"
        }
      />

      <AnimatePresence>
        {!ready && !error && (
          <motion.div
            key="glb-loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.25, ease: APPLE_EASE } }}
            exit={{ opacity: 0, transition: { duration: 0.35, ease: APPLE_EXIT_EASE } }}
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[13px] px-[21px]"
          >
            <p className="tabular text-[13px] leading-[21px] font-medium text-muted-foreground">
              Loading 3D Showroom... {progress > 0 ? `${progress}%` : ""}
            </p>
            <div className="h-[3px] w-[144px] overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-foreground transition-all duration-300"
                style={{ width: `${Math.max(8, progress)}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-0 flex items-center justify-center px-[21px] text-center">
          <p className="text-[13px] leading-[21px] text-muted-foreground">{error}</p>
        </div>
      )}
    </div>
  )
}
