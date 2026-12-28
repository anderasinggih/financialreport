"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { APPLE_EASE, APPLE_EXIT_EASE } from "@/components/MotionPrimitives"
import { cn } from "cn"

interface LightMatEntry {
  mat: import("three").MeshStandardMaterial
  kind: "head" | "brake" | "screen" | "flash"
  origColor: import("three").Color
  origEmissive: import("three").Color
  origEmissiveMap: import("three").Texture | null
  origIntensity: number
}

export function BmwShowroom3D({
  modelUrl = "/models/2018_bmw_m5_f90.glb",
  mode = "car",
  spinning = true,
  lightsOn = true,
  className,
}: {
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

        // True pitch-black studio void (#000000)
        const scene = new THREE.Scene()
        scene.background = new THREE.Color(0x000000)
        scene.fog = new THREE.FogExp2(0x000000, isCar ? 0.052 : 0.07)

        const camera = new THREE.PerspectiveCamera(
          isCar ? 34 : 32,
          width / height,
          0.1,
          100
        )
        const startPos = isCar
          ? new THREE.Vector3(7.4, 2.25, 7.6)
          : new THREE.Vector3(3.6, 2.0, 5.6)
        const heroPos = isCar
          ? new THREE.Vector3(4.95, 1.5, 5.2)
          : new THREE.Vector3(2.15, 1.5, 4.35)
        camera.position.copy(startPos)

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          powerPreference: "high-performance",
        })
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(width, height)
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = isCar ? 0.96 : 1.05
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        renderer.domElement.style.width = "100%"
        renderer.domElement.style.height = "100%"
        renderer.domElement.style.display = "block"
        container.appendChild(renderer.domElement)

        const pmrem = new THREE.PMREMGenerator(renderer)
        const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
        scene.environment = envTex
        scene.environmentIntensity = isCar ? 0.34 : 0.72

        // Focused studio lighting on the hero object only (zero ambient wash on floor)
        const hemi = new THREE.HemisphereLight(0xd4d4d8, 0x000000, isCar ? 0.2 : 0.45)
        scene.add(hemi)

        const overheadSpot = new THREE.SpotLight(
          0xffffff,
          isCar ? 14 : 26,
          22,
          Math.PI / 6.2,
          0.95,
          1.6
        )
        overheadSpot.position.set(0.5, 9.2, 0.8)
        overheadSpot.castShadow = true
        overheadSpot.shadow.mapSize.set(1024, 1024)
        overheadSpot.shadow.camera.near = 2
        overheadSpot.shadow.camera.far = 20
        overheadSpot.shadow.bias = -0.0005
        scene.add(overheadSpot)

        const keyLight = new THREE.DirectionalLight(0xffffff, isCar ? 0.55 : 1.05)
        keyLight.position.set(5.5, 4.0, 6.0)
        scene.add(keyLight)

        const rimLight = new THREE.DirectionalLight(0xcbd5e1, isCar ? 0.55 : 0.9)
        rimLight.position.set(-5.5, 2.8, -5.0)
        scene.add(rimLight)

        // Pitch-black floor (envMapIntensity: 0 keeps floor #000000 except under headlight rays)
        const floorGeo = new THREE.PlaneGeometry(100, 100)
        const floorMat = new THREE.MeshStandardMaterial({
          color: 0x000000,
          roughness: 0.92,
          metalness: 0.0,
          envMapIntensity: 0.0,
        })
        const floorMesh = new THREE.Mesh(floorGeo, floorMat)
        floorMesh.rotation.x = -Math.PI / 2
        floorMesh.position.y = 0
        floorMesh.receiveShadow = true
        scene.add(floorMesh)

        const ringRadius = isCar ? 2.95 : 1.38
        const ringGeo = new THREE.RingGeometry(ringRadius, ringRadius + 0.014, 128)
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.1,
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
        controls.target.set(0, isCar ? 0.42 : 1.32, 0)
        controls.minPolarAngle = isCar ? Math.PI * 0.18 : Math.PI * 0.2
        controls.maxPolarAngle = isCar ? Math.PI * 0.48 : Math.PI * 0.58
        controls.autoRotate = spinningRef.current
        controls.autoRotateSpeed = isCar ? 0.8 : 1.1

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
        const volumetricCones: import("three").Mesh[] = []
        const beamLights: (import("three").SpotLight | import("three").PointLight)[] = []
        const disposableGeos: import("three").BufferGeometry[] = []
        const disposableMats: import("three").Material[] = []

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

            const lengthAlongZ = rawSize.z >= rawSize.x
            const lateralAxis: "x" | "z" = lengthAlongZ ? "x" : "z"
            const forwardAxis: "x" | "z" = lengthAlongZ ? "z" : "x"

            const getMeshWorldBox = (mesh: import("three").Mesh) => {
              mesh.geometry.computeBoundingBox()
              const b = new THREE.Box3()
              if (mesh.geometry.boundingBox) {
                b.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld)
              }
              return b
            }

            const splitAlongLateral = (
              mesh: import("three").Mesh
            ): [import("three").Vector3, import("three").Vector3] | null => {
              const posAttr = mesh.geometry.getAttribute("position")
              if (!posAttr) return null
              const box = getMeshWorldBox(mesh)
              const mid = new THREE.Vector3()
              box.getCenter(mid)
              const aSum = new THREE.Vector3()
              const bSum = new THREE.Vector3()
              let aCount = 0
              let bCount = 0
              const v = new THREE.Vector3()
              for (let i = 0; i < posAttr.count; i++) {
                v.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld)
                if (v[lateralAxis] < mid[lateralAxis]) {
                  aSum.add(v)
                  aCount++
                } else {
                  bSum.add(v)
                  bCount++
                }
              }
              if (!aCount || !bCount) return null
              return [aSum.divideScalar(aCount), bSum.divideScalar(bCount)]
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

                // Clear smoked black outer glass texture (tex14) so LED headlights shine clearly without gray haze
                if (isCar && matName === "EXt_GLASS" && !seenMaterials.has(mat.uuid)) {
                  seenMaterials.add(mat.uuid)
                  mat.map = null
                  mat.color.setHex(0xcbd5e1)
                  mat.opacity = 0.2
                  mat.transparent = true
                  mat.depthWrite = false
                  mat.roughness = 0.1
                  mat.envMapIntensity = 0.35
                  if ("clearcoat" in mat) {
                    (mat as import("three").MeshPhysicalMaterial).clearcoat = 0.4
                  }
                  mat.needsUpdate = true
                  continue
                }
                if (isCar && matName === "redg" && !seenMaterials.has(mat.uuid)) {
                  seenMaterials.add(mat.uuid)
                  mat.opacity = 0.32
                  mat.depthWrite = false
                  mat.needsUpdate = true
                  continue
                }

                if (isCar) {
                  if (
                    matName === "BMW_M5CompetitionReward_2019LightEmissiveA_Material" &&
                    !headClusters
                  ) {
                    headClusters = splitAlongLateral(mesh)
                  }
                  if (matName === "reartail" && !tailClusters) {
                    tailClusters = splitAlongLateral(mesh)
                  }
                }

                if (seenMaterials.has(mat.uuid)) continue

                let kind: LightMatEntry["kind"] | null = null
                if (isCar) {
                  if (matName === "BMW_M5CompetitionReward_2019LightEmissiveA_Material") {
                    kind = "head"
                  } else if (matName === "reartail") {
                    kind = "brake"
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
                    origEmissiveMap: mat.emissiveMap ?? null,
                    origIntensity: mat.emissiveIntensity ?? 1,
                  })
                }
              }
            })

            if (isCar && headClusters) {
              const hArr = headClusters as [
                import("three").Vector3,
                import("three").Vector3,
              ]
              const headAvgFwd = (hArr[0][forwardAxis] + hArr[1][forwardAxis]) / 2
              const forwardSign = headAvgFwd >= 0 ? 1 : -1

              const forwardVec =
                forwardAxis === "x"
                  ? new THREE.Vector3(forwardSign, 0, 0)
                  : new THREE.Vector3(0, 0, forwardSign)

              const rayDir = forwardVec
                .clone()
                .add(new THREE.Vector3(0, -0.14, 0))
                .normalize()
              const coneLength = 4.6

              const createVolumetricConeMat = () =>
                new THREE.ShaderMaterial({
                  transparent: true,
                  depthWrite: false,
                  side: THREE.DoubleSide,
                  blending: THREE.AdditiveBlending,
                  uniforms: {
                    uColor: { value: new THREE.Color(0xdbeafe) },
                    uOpacity: { value: 0.16 },
                  },
                  vertexShader: `
                    varying vec2 vUv;
                    varying vec3 vNormalView;
                    varying vec3 vViewPos;
                    void main() {
                      vUv = uv;
                      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                      vViewPos = -mvPos.xyz;
                      vNormalView = normalize(normalMatrix * normal);
                      gl_Position = projectionMatrix * mvPos;
                    }
                  `,
                  fragmentShader: `
                    uniform vec3 uColor;
                    uniform float uOpacity;
                    varying vec2 vUv;
                    varying vec3 vNormalView;
                    varying vec3 vViewPos;
                    void main() {
                      float axial = pow(clamp(vUv.y, 0.0, 1.0), 2.1);
                      float nearFade = smoothstep(1.0, 0.94, vUv.y);
                      float fresnel = pow(abs(dot(normalize(vNormalView), normalize(vViewPos))), 2.2);
                      float alpha = uOpacity * axial * (0.35 + 0.65 * nearFade) * fresnel;
                      gl_FragColor = vec4(uColor, alpha);
                    }
                  `,
                })

              hArr.forEach((pos) => {
                const origin = pos.clone().addScaledVector(forwardVec, 0.08)

                // Local fill inside headlight housing so reflector bezels visibly light up
                const housingGlow = new THREE.PointLight(0xeef6ff, 2.4, 1.3, 1.8)
                housingGlow.position.copy(pos).addScaledVector(forwardVec, 0.04)
                lightRigGroup.add(housingGlow)
                beamLights.push(housingGlow)

                const beam = new THREE.SpotLight(
                  0xe2eeff,
                  22,
                  11,
                  Math.PI / 6.2,
                  0.92,
                  1.5
                )
                beam.position.copy(origin)
                beam.target.position.copy(origin).addScaledVector(rayDir, 6.2)
                beam.target.position.y = 0.02
                lightRigGroup.add(beam)
                lightRigGroup.add(beam.target)
                beamLights.push(beam)

                const coneGeo = new THREE.CylinderGeometry(
                  0.11,
                  0.92,
                  coneLength,
                  32,
                  1,
                  true
                )
                coneGeo.translate(0, -coneLength / 2, 0)
                const coneMat = createVolumetricConeMat()
                const cone = new THREE.Mesh(coneGeo, coneMat)
                cone.position.copy(origin)
                cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), rayDir)
                cone.renderOrder = 2
                lightRigGroup.add(cone)
                volumetricCones.push(cone)
                disposableGeos.push(coneGeo)
                disposableMats.push(coneMat)
              })

              if (tailClusters) {
                const tArr = tailClusters as [
                  import("three").Vector3,
                  import("three").Vector3,
                ]
                const rearDir = forwardVec.clone().negate()
                tArr.forEach((pos) => {
                  const rearGlow = new THREE.PointLight(0xb91c1c, 0.65, 1.9, 2.0)
                  rearGlow.position.copy(pos).addScaledVector(rearDir, 0.22)
                  lightRigGroup.add(rearGlow)
                  beamLights.push(rearGlow)
                })
              }
            }

            const applyLights = (enabled: boolean) => {
              lightEntries.forEach((entry) => {
                if (!enabled) {
                  if (entry.kind === "screen") {
                    entry.mat.emissiveIntensity = 0.08
                  } else {
                    entry.mat.color.copy(entry.origColor)
                    entry.mat.emissive.copy(entry.origEmissive)
                    entry.mat.emissiveMap = entry.origEmissiveMap
                    entry.mat.emissiveIntensity = entry.origIntensity
                  }
                } else if (entry.kind === "head") {
                  entry.mat.color.setHex(0xffffff)
                  entry.mat.emissive.setHex(0xeef6ff)
                  entry.mat.emissiveMap = null
                  entry.mat.emissiveIntensity = 3.2
                } else if (entry.kind === "brake") {
                  entry.mat.color.setHex(0xdc2626)
                  entry.mat.emissive.setHex(0xdc2626)
                  entry.mat.emissiveMap = null
                  entry.mat.emissiveIntensity = 1.6
                } else if (entry.kind === "screen") {
                  entry.mat.emissive.setHex(0xffffff)
                  entry.mat.emissiveIntensity = 1.4
                } else if (entry.kind === "flash") {
                  entry.mat.emissive.setHex(0xfff4d6)
                  entry.mat.emissiveIntensity = 1.6
                }
                entry.mat.needsUpdate = true
              })
              volumetricCones.forEach((c) => {
                c.visible = enabled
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
          applyLightsRef.current = null
          controls.removeEventListener("start", onStartDrag)
          controls.removeEventListener("end", onEndDrag)
          controls.dispose()
          disposableGeos.forEach((g) => g.dispose())
          disposableMats.forEach((m) => m.dispose())
          envTex.dispose()
          pmrem.dispose()
          floorGeo.dispose()
          floorMat.dispose()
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
  }, [modelUrl, mode])

  return (
    <div
      className={cn(
        "relative flex h-full w-full min-h-[340px] select-none items-center justify-center overflow-hidden bg-black",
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
            <p className="tabular text-[13px] leading-[21px] font-medium text-zinc-400">
              Loading 3D Showroom... {progress > 0 ? `${progress}%` : ""}
            </p>
            <div className="h-[3px] w-[144px] overflow-hidden rounded-full bg-zinc-900">
              <div
                className="h-full rounded-full bg-white transition-all duration-300"
                style={{ width: `${Math.max(8, progress)}%` }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-0 flex items-center justify-center px-[21px] text-center">
          <p className="text-[13px] leading-[21px] text-zinc-400">{error}</p>
        </div>
      )}
    </div>
  )
}
