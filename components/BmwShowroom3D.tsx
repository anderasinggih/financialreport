"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { APPLE_EASE, APPLE_EXIT_EASE } from "@/components/MotionPrimitives"
import { cn } from "cn"

export function BmwShowroom3D({
  isDark = false,
  modelUrl = "/models/2018_bmw_m5_f90.glb",
  spinning = true,
  className,
}: {
  isDark?: boolean
  modelUrl?: string
  spinning?: boolean
  className?: string
}) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [progress, setProgress] = useState(0)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const spinningRef = useRef(spinning)
  const resumeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    spinningRef.current = spinning
  }, [spinning])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    let animId = 0
    let resizeObserver: ResizeObserver | null = null
    let cleanupRenderer: (() => void) | null = null

    async function init() {
      try {
        const [THREE, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] =
          await Promise.all([
            import("three"),
            import("three/examples/jsm/loaders/GLTFLoader.js"),
            import("three/examples/jsm/controls/OrbitControls.js"),
            import("three/examples/jsm/environments/RoomEnvironment.js"),
          ])

        if (disposed || !container) return

        const width = Math.max(container.clientWidth, 320)
        const height = Math.max(container.clientHeight, 320)

        const scene = new THREE.Scene()

        const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100)
        const startPos = new THREE.Vector3(7.6, 2.55, 8.2)
        const heroPos = new THREE.Vector3(5.1, 1.62, 5.75)
        camera.position.copy(startPos)

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = isDark ? 1.05 : 0.98
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        renderer.domElement.style.width = "100%"
        renderer.domElement.style.height = "100%"
        renderer.domElement.style.display = "block"
        container.appendChild(renderer.domElement)

        // Subtle studio environment reflections without harsh blown-out glare
        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex
        scene.environmentIntensity = isDark ? 0.55 : 0.72

        // Balanced soft overhead studio lighting
        const hemi = new THREE.HemisphereLight(
          0xf8fafc,
          isDark ? 0x111113 : 0xd4d4d8,
          isDark ? 0.45 : 0.65
        )
        scene.add(hemi)

        const overheadSpot = new THREE.SpotLight(
          0xffffff,
          isDark ? 65 : 55,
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

        const keyLight = new THREE.DirectionalLight(0xffffff, isDark ? 1.15 : 1.05)
        keyLight.position.set(5.5, 4.5, 6.5)
        scene.add(keyLight)

        const rimLight = new THREE.DirectionalLight(0xe2e8f0, isDark ? 0.95 : 0.55)
        rimLight.position.set(-6.0, 3.0, -5.5)
        scene.add(rimLight)

        // Centered turntable shadow plane + clean calibrated ring
        const shadowPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(18, 18),
          new THREE.ShadowMaterial({ opacity: isDark ? 0.6 : 0.2 })
        )
        shadowPlane.rotation.x = -Math.PI / 2
        shadowPlane.position.y = 0
        shadowPlane.receiveShadow = true
        scene.add(shadowPlane)

        const ringGeo = new THREE.RingGeometry(2.96, 2.985, 128)
        const ringMat = new THREE.MeshBasicMaterial({
          color: isDark ? 0xffffff : 0x18181b,
          transparent: true,
          opacity: isDark ? 0.16 : 0.11,
          side: THREE.DoubleSide,
        })
        const ring = new THREE.Mesh(ringGeo, ringMat)
        ring.rotation.x = -Math.PI / 2
        ring.position.y = 0.003
        scene.add(ring)

        const controls = new OrbitControls(camera, renderer.domElement)
        controls.enableDamping = true
        controls.dampingFactor = 0.055
        controls.enablePan = false
        controls.enableZoom = false
        controls.target.set(0, 0.48, 0)
        controls.minPolarAngle = Math.PI * 0.18
        controls.maxPolarAngle = Math.PI * 0.48
        controls.autoRotate = spinningRef.current
        controls.autoRotateSpeed = 0.85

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

        const loader = new GLTFLoader()
        loader.load(
          modelUrl,
          (gltf) => {
            if (disposed) return
            const car = gltf.scene
            car.updateMatrixWorld(true)

            // Compute exact bounding box excluding stray outlier emissive/helper meshes (> 4 units from origin)
            const bodyBox = new THREE.Box3()
            const meshBox = new THREE.Box3()
            const meshSize = new THREE.Vector3()
            const meshCenter = new THREE.Vector3()

            car.traverse((node) => {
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
                  meshBox.getCenter(meshCenter)
                  if (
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

            if (bodyBox.isEmpty()) {
              bodyBox.setFromObject(car)
            }

            const rawSize = new THREE.Vector3()
            bodyBox.getSize(rawSize)
            const maxHoriz = Math.max(rawSize.x, rawSize.z) || 1
            const scale = 4.6 / maxHoriz

            const rawCenter = new THREE.Vector3()
            bodyBox.getCenter(rawCenter)

            const pivot = new THREE.Group()
            car.scale.setScalar(scale)
            car.position.set(
              -rawCenter.x * scale,
              -bodyBox.min.y * scale,
              -rawCenter.z * scale
            )
            pivot.add(car)
            scene.add(pivot)

            // Keep center slightly shifted up on mobile/short viewports? Wait: keeping target (0, 0.42, 0) frames the car dead-center cleanly
            controls.target.set(0, 0.42, 0)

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
          renderer.render(scene, camera)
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
        })
        resizeObserver.observe(container)

        cleanupRenderer = () => {
          controls.removeEventListener("start", onStartDrag)
          controls.removeEventListener("end", onEndDrag)
          controls.dispose()
          envTex.dispose()
          pmrem.dispose()
          ringGeo.dispose()
          ringMat.dispose()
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
  }, [isDark, modelUrl])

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
        aria-label="Interactive 3D BMW F90 Showroom"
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
