import React, { useRef, useEffect, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import { Hands, Results, HAND_CONNECTIONS } from '@mediapipe/hands';
import { Camera } from '@mediapipe/camera_utils';

// --- Styles & Vibe ---
// Record Sharing APP의 '따뜻한 베이지' 톤과 미니멀리즘 적용
const THEME = {
  beige: '#F5F5DC',
  darkText: '#4A4A4A',
  accent: '#D4C4A8',
  danger: '#E07A5F',
};

const styles = {
  container: {
    position: 'relative' as const,
    width: '100vw',
    height: '100vh',
    backgroundColor: THEME.beige,
    overflow: 'hidden',
    display: 'flex',
    justifyContent: 'center',
    alignItems: 'center',
    fontFamily: \"'Helvetica Neue', sans-serif\",
  },
  videoLayer: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover' as const,
    transform: 'scaleX(-1)', // 거울 모드
  },
  canvasLayer: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    transform: 'scaleX(-1)', // 드로잉도 거울 모드 좌표계 대응
  },
  uiOverlay: {
    position: 'absolute' as const,
    zIndex: 10,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    pointerEvents: 'none' as const, // 제스처 방해 금지
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusBadge: {
    position: 'absolute' as const,
    top: '20px',
    padding: '10px 20px',
    backgroundColor: 'rgba(245, 245, 220, 0.9)',
    borderRadius: '30px',
    color: THEME.darkText,
    fontWeight: 600,
    boxShadow: '0 4px 15px rgba(0,0,0,0.1)',
    transition: 'all 0.3s ease',
  },
  countdown: {
    fontSize: '12rem',
    color: 'white',
    textShadow: '0 0 20px rgba(0,0,0,0.3)',
    animation: 'pulse 1s infinite',
  },
  resultModal: {
    position: 'absolute' as const,
    zIndex: 20,
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    backgroundColor: THEME.beige,
    display: 'flex',
    flexDirection: 'column' as const,
    justifyContent: 'center',
    alignItems: 'center',
    gap: '20px',
  },
  polaroid: {
    backgroundColor: 'white',
    padding: '15px 15px 50px 15px',
    boxShadow: '0 10px 30px rgba(0,0,0,0.15)',
    transform: 'rotate(-2deg)',
  },
  resultImage: {
    maxWidth: '80vw',
    maxHeight: '70vh',
    border: '1px solid #eee',
  },
  button: {
    padding: '12px 30px',
    backgroundColor: THEME.darkText,
    color: THEME.beige,
    border: 'none',
    borderRadius: '5px',
    cursor: 'pointer',
    fontSize: '1rem',
    fontWeight: 600,
    marginTop: '20px',
  },
};

const AirDrawingPhotoBooth: React.FC = () => {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // 상태 관리
  const [mode, setMode] = useState<'IDLE' | 'DRAWING' | 'COUNTDOWN' | 'CAPTURED'>('IDLE');
  const [count, setCount] = useState<number | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState(\"손을 펴서 그림을 그려보세요\");
  
  // 드로잉 로직을 위한 Ref (React 렌더링 사이클과 무관하게 즉시 반응 필요)
  const isDrawingRef = useRef(false);
  const prevPointRef = useRef<{ x: number; y: number } | null>(null);
  const emptyHandFramesRef = useRef(0); // 주먹 쥔 상태 지속 프레임 확인용

  // 1. 제스처 감지 및 드로잉 로직
  const onResults = useCallback((results: Results) => {
    const canvas = canvasRef.current;
    const video = webcamRef.current?.video;
    
    if (!canvas || !video) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 캔버스 크기를 비디오 크기에 맞춤 (초기 1회 혹은 리사이즈 시)
    if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      // 캔버스 초기화 시 스타일 재설정 (선 굵기, 색상)
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#FFFFFF'; // 그림 색상 (흰색)
      ctx.shadowColor = 'rgba(0,0,0,0.2)';
      ctx.shadowBlur = 4;
    }

    // 손 감지 여부 확인
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0];
      
      // 검지 손가락 끝 (Index Finger Tip: 8)
      const x = landmarks[8].x * canvas.width;
      const y = landmarks[8].y * canvas.height;

      // 제스처 판단 알고리즘: 손가락이 펴져있는지 확인
      // 간단한 로직: 검지 끝(8)이 검지 시작점(5)보다 멀리 있고, 
      // 동시에 다른 손가락들도 펴져 있으면 'Open', 아니면 'Fist'로 간주
      // 여기서는 \"검지가 펴져있으면 그린다, 주먹을 쥐면 멈춘다\"로 구현
      
      const isIndexExtended = landmarks[8].y < landmarks[6].y; // 위쪽을 향할 때 (좌표계 주의)
      // 조금 더 강건한 \"주먹\" 감지: 모든 손가락 끝이 손바닥(0)에 가까움
      // 단순화: 검지(8), 중지(12), 약지(16), 소지(20)가 모두 접혀있는가?
      
      const isFist = 
        landmarks[8].y > landmarks[6].y && 
        landmarks[12].y > landmarks[10].y && 
        landmarks[16].y > landmarks[14].y;

      // 모드 전환 로직
      if (!isFist) {
        // 손을 펴고 있음 -> 그리기 모드
        setStatusMessage(\"Drawing...\");
        emptyHandFramesRef.current = 0;
        
        // 카운트다운 중 다시 그리면 취소
        if (mode === 'COUNTDOWN') {
            setMode('DRAWING');
            setCount(null);
        } else if (mode === 'IDLE') {
            setMode('DRAWING');
        }

        // 드로잉 실행
        if (prevPointRef.current) {
          // 선형 보간 (Smoothing) 처리 없이 즉각 반응성을 위해 바로 그림
          ctx.beginPath();
          ctx.moveTo(prevPointRef.current.x, prevPointRef.current.y);
          ctx.lineTo(x, y);
          ctx.stroke();
        }
        prevPointRef.current = { x, y };
        isDrawingRef.current = true;

      } else {
        // 주먹 쥠 -> 멈춤 및 카운트다운 트리거
        prevPointRef.current = null;
        isDrawingRef.current = false;
        
        // 주먹 상태가 일정 프레임 이상 유지되면 트리거 (오작동 방지)
        emptyHandFramesRef.current += 1;
        
        if (mode === 'DRAWING' && emptyHandFramesRef.current > 10) {
           setStatusMessage(\"Snapshot in 3...\");
           startCountdown();
        }
      }
    } else {
      // 손이 화면에서 사라짐
      prevPointRef.current = null;
      isDrawingRef.current = false;
    }
  }, [mode]);

  // 2. 카운트다운 및 촬영 로직
  const startCountdown = () => {
    setMode('COUNTDOWN');
    setCount(3);
  };

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (mode === 'COUNTDOWN' && count !== null) {
      if (count > 0) {
        timer = setTimeout(() => setCount(count - 1), 1000);
      } else {
        // Count 0 -> Capture
        captureImage();
      }
    }
    return () => clearTimeout(timer);
  }, [count, mode]);

  // 3. 레이어 병합 및 이미지 저장 (핵심 기술)
  const captureImage = () => {
    const video = webcamRef.current?.video;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    // 최종 합성을 위한 임시 캔버스 생성
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = video.videoWidth;
    finalCanvas.height = video.videoHeight;
    const ctx = finalCanvas.getContext('2d');
    
    if (ctx) {
      // 1. 비디오 프레임 그리기 (거울 모드 적용)
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(video, -finalCanvas.width, 0, finalCanvas.width, finalCanvas.height);
      ctx.restore();

      // 2. 사용자가 그린 드로잉 레이어 얹기 (이미 캔버스는 거울모드로 보여지지만 데이터는 정방향일 수 있음)
      // *중요*: 보여지는 Canvas는 CSS로 transform: scaleX(-1) 되어있음.
      // 실제 그려진 데이터는 좌표가 반대일 수 있으므로 이를 맞춰줌.
      // 본 로직에서는 x좌표를 (width - x)로 변환하지 않고 CSS로만 반전했으므로
      // 합성 시에도 Canvas를 그대로 얹되, CSS 반전 효과를 굽기 위해 캔버스 자체를 뒤집어 그림.
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(canvas, -finalCanvas.width, 0);
      ctx.restore();

      // 3. 베이지 톤 필터 살짝 적용 (Vibe Matching)
      ctx.fillStyle = 'rgba(245, 245, 220, 0.1)';
      ctx.fillRect(0, 0, finalCanvas.width, finalCanvas.height);

      const dataUrl = finalCanvas.toDataURL('image/png');
      setCapturedImage(dataUrl);
      setMode('CAPTURED');
    }
  };

  // 4. MediaPipe 초기화
  useEffect(() => {
    const hands = new Hands({
      locateFile: (file) => {
        return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
      },
    });

    hands.setOptions({
      maxNumHands: 1,
      modelComplexity: 1,
      minDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });

    hands.onResults(onResults);

    if (webcamRef.current && webcamRef.current.video) {
      const camera = new Camera(webcamRef.current.video, {
        onFrame: async () => {
          if (webcamRef.current?.video) {
            await hands.send({ image: webcamRef.current.video });
          }
        },
        width: 1280,
        height: 720,
      });
      camera.start();
    }
  }, [onResults]);

  // 리셋 핸들러
  const handleReset = () => {
    const canvas = canvasRef.current;
    if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setCapturedImage(null);
    setMode('IDLE');
    setStatusMessage(\"손을 펴서 그림을 그려보세요\");
  };

  return (
    <div style={styles.container}>
      {/* --- Layers --- */}
      
      {/* Layer 1: Webcam Feed */}
      <Webcam
        ref={webcamRef}
        audio={false}
        style={styles.videoLayer}
        screenshotFormat=\"image/png\"
        videoConstraints={{ facingMode: 'user', width: 1280, height: 720 }}
      />

      {/* Layer 2: Drawing Canvas */}
      <canvas ref={canvasRef} style={styles.canvasLayer} />

      {/* Layer 3: UI Overlay (Status & Countdown) */}
      {mode !== 'CAPTURED' && (
        <div style={styles.uiOverlay}>
          <div style={styles.statusBadge}>
            {statusMessage}
          </div>
          
          {mode === 'COUNTDOWN' && count !== null && (
            <div style={styles.countdown}>
                {count === 0 ? 'Cheese!' : count}
            </div>
          )}
        </div>
      )}

      {/* Layer 4: Result Modal */}
      {mode === 'CAPTURED' && capturedImage && (
        <div style={styles.resultModal}>
          <div style={styles.polaroid}>
            <img src={capturedImage} alt=\"Artistic Self\" style={styles.resultImage} />
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
             <a 
                href={capturedImage} 
                download=\"air-drawing-moment.png\"
                style={{ textDecoration: 'none' }}
             >
                <button style={styles.button}>저장하기</button>
             </a>
             <button 
                style={{ ...styles.button, backgroundColor: 'transparent', color: THEME.darkText, border: `1px solid ${THEME.darkText}` }} 
                onClick={handleReset}
             >
                다시 찍기
             </button>
          </div>
        </div>
      )}
      
      {/* CSS Animation for Countdown Pulse */}
      <style>{`
        @keyframes pulse {
          0% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.2); opacity: 0.8; }
          100% { transform: scale(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
};

export default AirDrawingPhotoBooth;
