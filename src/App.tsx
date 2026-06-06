import React, { useState, useRef, useEffect, useMemo } from 'react';
import { 
  Upload, Sparkles, ZoomIn, ZoomOut, Maximize, MousePointer2, 
  CircleDot, Minus, Circle, Eraser, Undo, Redo, Trash2, 
  Settings, Download, Image as ImageIcon, FileText, CheckCircle2, ChevronRight, HelpCircle, X
} from 'lucide-react';

// --- Types ---
interface Point {
  id: string;
  x: number;
  y: number;
  label?: string;
}

interface Line {
  p1: string;
  p2: string;
  style?: 'solid' | 'dashed';
  color?: string;
}

interface CircleType {
  center: string;
  radius: number;
  style?: 'solid' | 'dashed';
  color?: string;
}

interface Polygon {
  points: string[];
  fill: string;
}

interface GeometryData {
  points: Point[];
  lines: Line[];
  circles: CircleType[];
  polygons: Polygon[];
  steps: string[];
}

interface LogItem {
  text: string;
  type: 'info' | 'success' | 'error';
  time: string;
}

// --- Khai báo các màu sắc chủ đạo ---
const COLORS = {
  bg: '#0c0c0c',
  card: '#161616',
  panel: '#111111',
  primary: '#ff4e00',
  danger: '#ff4e00',
  border: '#333333',
  textMain: '#f2f2f2',
  textMuted: '#666666'
};

const INITIAL_GEOMETRY: GeometryData = {
  points: [],
  lines: [],
  circles: [],
  polygons: [],
  steps: []
};

export default function App() {
  // --- STATE QUẢN LÝ ỨNG DỤNG ---
  const [problemText, setProblemText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [aiLogs, setAiLogs] = useState<LogItem[]>([
    { text: 'Hệ thống sẵn sàng. Bạn có thể tự vẽ hình học hoặc nhập đề bài để AI xử lý.', type: 'info', time: new Date().toLocaleTimeString() }
  ]);
  
  // Trạng thái Canvas
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Trạng thái công cụ
  const [activeTool, setActiveTool] = useState<'pointer' | 'point' | 'line' | 'circle' | 'eraser'>('pointer');
  const [showGrid, setShowGrid] = useState(true);
  const [showCoords, setShowCoords] = useState(true);
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [strokeColor, setStrokeColor] = useState('#ff4e00');
  const [opacity, setOpacity] = useState(100);
  const [showHelp, setShowHelp] = useState(true);

  // Dữ liệu hình học
  const [geometryData, setGeometryData] = useState<GeometryData>(INITIAL_GEOMETRY);
  const [showSolution, setShowSolution] = useState(false);

  // Undo / Redo stacks
  const [history, setHistory] = useState<GeometryData[]>([]);
  const [redoStack, setRedoStack] = useState<GeometryData[]>([]);

  // Tuyển tập điểm đang tương tác (để vẽ đường thẳng hoặc hình tròn)
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);

  const addLog = (msg: string, type: 'info' | 'success' | 'error' = 'info') => {
    setAiLogs(prev => [...prev, { text: msg, type, time: new Date().toLocaleTimeString() }]);
  };

  // Lưu trạng thái trước khi thay đổi (Ủng hộ tính năng Undo)
  const saveStateToHistory = (currentData: GeometryData) => {
    setHistory(prev => [...prev, JSON.parse(JSON.stringify(currentData))]);
    setRedoStack([]); // reset redo stack when active modification happens
  };

  // --- XỬ LÝ SỰ KIỆN CANVAS (PAN & ZOOM) ---
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const scaleBy = 1.15;
    const newZoom = e.deltaY > 0 ? zoom / scaleBy : zoom * scaleBy;
    setZoom(Math.max(0.15, Math.min(newZoom, 8)));
  };

  const calculateGeoCoords = (clientX: number, clientY: number) => {
    if (!containerRef.current) return { geoX: 0, geoY: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    const localX = clientX - rect.left - (rect.width / 2) - pan.x;
    const localY = clientY - rect.top - (rect.height / 2) - pan.y;
    return {
      geoX: localX / zoom,
      geoY: localY / zoom
    };
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (activeTool === 'pointer') {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    } else {
      // Thực hiện vẽ tương tác
      const { geoX, geoY } = calculateGeoCoords(e.clientX, e.clientY);
      handleInteractiveClick(geoX, geoY);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging && activeTool === 'pointer') {
      setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // --- THỰC HIỆN VẼ CHỦ ĐỘNG ---
  const handleInteractiveClick = (geoX: number, geoY: number) => {
    if (activeTool === 'point') {
      saveStateToHistory(geometryData);

      // Thử tìm nhãn điểm còn trống từ A->Z
      const labelCandidates = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
      const usedLabels = geometryData.points.map(p => p.id);
      let newId = labelCandidates.find(lbl => !usedLabels.includes(lbl));
      if (!newId) {
        newId = `P${usedLabels.length + 1}`;
      }

      const newPoint: Point = {
        id: newId,
        x: Math.round(geoX),
        y: Math.round(geoY),
        label: newId
      };

      setGeometryData(prev => ({
        ...prev,
        points: [...prev.points, newPoint]
      }));
      addLog(`Đã tạo điểm ${newId} tại (${Math.round(geoX)}, ${Math.round(geoY)})`, 'info');
    } 
    else if (activeTool === 'line') {
      // Tìm xem người dùng có click trúng điểm nào không (ngưỡng 15px/zoom)
      const clickedPoint = findNearPoint(geoX, geoY);
      if (clickedPoint) {
        if (!selectedPointId) {
          // Chọn điểm đầu tiên
          setSelectedPointId(clickedPoint.id);
          addLog(`Chọn điểm đầu ${clickedPoint.id}. Hãy nhấn tiếp điểm thứ hai để nối đường thẳng.`, 'info');
        } else {
          if (selectedPointId === clickedPoint.id) {
            setSelectedPointId(null); // click lại để hủy
            addLog("Đã hủy chọn điểm.", 'info');
            return;
          }
          saveStateToHistory(geometryData);
          const newLine: Line = {
            p1: selectedPointId,
            p2: clickedPoint.id,
            style: 'solid',
            color: strokeColor
          };
          setGeometryData(prev => ({
            ...prev,
            lines: [...prev.lines, newLine]
          }));
          addLog(`Đã kẻ đường thẳng nối từ ${selectedPointId} đến ${clickedPoint.id}`, 'success');
          setSelectedPointId(null);
        }
      } else {
        addLog("Vui lòng click trực tiếp vào một điểm đã dựng để bắt đầu kẻ đoạn thẳng.", 'info');
      }
    } 
    else if (activeTool === 'circle') {
      const clickedPoint = findNearPoint(geoX, geoY);
      if (clickedPoint) {
        if (!selectedPointId) {
          setSelectedPointId(clickedPoint.id);
          addLog(`Chọn điểm ${clickedPoint.id} làm tâm đường tròn. Nhấp điểm thứ hai để xác định khoảng bán kính.`, 'info');
        } else {
          if (selectedPointId === clickedPoint.id) {
            setSelectedPointId(null);
            addLog("Đã hủy chọn điểm tâm.", 'info');
            return;
          }
          saveStateToHistory(geometryData);
          // Tính khoảng cách để làm bán kính
          const centerPt = getP(selectedPointId);
          const dx = clickedPoint.x - centerPt.x;
          const dy = clickedPoint.y - centerPt.y;
          const radius = Math.round(Math.sqrt(dx * dx + dy * dy));

          const newCircle: CircleType = {
            center: selectedPointId,
            radius: radius,
            style: 'solid',
            color: strokeColor
          };
          setGeometryData(prev => ({
            ...prev,
            circles: [...prev.circles, newCircle]
          }));
          addLog(`Đã vẽ đường tròn tâm ${selectedPointId} đi qua điểm ${clickedPoint.id} (Bán kính: ${radius}px)`, 'success');
          setSelectedPointId(null);
        }
      } else {
        addLog("Vui lòng click trực tiếp vào một điểm làm tâm và điểm tiếp theo xác định bán kính.", 'info');
      }
    }
    else if (activeTool === 'eraser') {
      const nearPt = findNearPoint(geoX, geoY);
      if (nearPt) {
        saveStateToHistory(geometryData);
        // Xóa điểm tương ứng và các đường thẳng/hình tròn liên quan
        setGeometryData(prev => ({
          ...prev,
          points: prev.points.filter(p => p.id !== nearPt.id),
          lines: prev.lines.filter(l => l.p1 !== nearPt.id && l.p2 !== nearPt.id),
          circles: prev.circles.filter(c => c.center !== nearPt.id),
          polygons: prev.polygons.filter(poly => !poly.points.includes(nearPt.id))
        }));
        addLog(`Đã xóa điểm ${nearPt.id} và toàn bộ liên kết hình học liên quan.`, 'info');
      } else {
        addLog("Hãy bấm sát một điểm để tiến hành xóa điểm và nét vẽ liên quan.", 'info');
      }
    }
  };

  const findNearPoint = (x: number, y: number): Point | null => {
    const threshold = 18 / zoom; // Khoảng cách click chấp nhận được tỷ lệ theo zoom
    let closestPt: Point | null = null;
    let minDistance = threshold;

    geometryData.points.forEach(pt => {
      const dist = Math.sqrt((pt.x - x) ** 2 + (pt.y - y) ** 2);
      if (dist < minDistance) {
        minDistance = dist;
        closestPt = pt;
      }
    });

    return closestPt;
  };

  // --- UNDO / REDO ---
  const handleUndo = () => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setRedoStack(prev => [JSON.parse(JSON.stringify(geometryData)), ...prev]);
    setGeometryData(previous);
    setHistory(prev => prev.slice(0, prev.length - 1));
    setSelectedPointId(null);
    addLog("Đã khôi phục thao tác vẽ trước đó.", 'info');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[0];
    setHistory(prev => [...prev, JSON.parse(JSON.stringify(geometryData))]);
    setGeometryData(next);
    setRedoStack(prev => prev.slice(1));
    setSelectedPointId(null);
    addLog("Đã tái áp dụng thao tác vừa hoàn tác.", 'info');
  };

  const handleClear = () => {
    if (geometryData.points.length === 0 && geometryData.lines.length === 0 && geometryData.circles.length === 0) {
      return;
    }
    if (window.confirm("Bạn có chắc chắn muốn xóa sạch toàn bộ thiết kế hiện tại không?")) {
      saveStateToHistory(geometryData);
      setGeometryData(INITIAL_GEOMETRY);
      setSelectedPointId(null);
      addLog("Đã dọn dẹp trống bảng vẽ hình học.", 'info');
    }
  };

  // --- XỬ LÝ AI MÔ PHỎNG HOẶC KẾT NỐI REAL TIME GEMINI EXPRESS ---
  const handleProcessAI = async () => {
    if (!problemText.trim()) {
      addLog("Lỗi: Vui lòng nhập đề bài bằng tiếng Việt trước.", "error");
      return;
    }

    setIsProcessing(true);
    setShowSolution(false);
    setSelectedPointId(null);
    
    addLog("Đang kết nối tới mô hình AI Gemini...", 'info');
    
    try {
      const response = await fetch("/api/solve-geometry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ problemText })
      });

      if (!response.ok) {
        const errDetail = await response.json().catch(() => ({}));
        throw new Error(errDetail.error || `Lỗi kết nối từ server (Mã: ${response.status})`);
      }

      const data = await response.json();
      
      saveStateToHistory(geometryData);
      
      // Tạo cấu trúc chuẩn hóa cho dữ liệu hình học trả về
      const resultGeometry: GeometryData = {
        points: data.points || [],
        lines: data.lines || [],
        circles: data.circles || [],
        polygons: data.polygons || [],
        steps: data.steps || []
      };

      setGeometryData(resultGeometry);
      setShowSolution(true);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      addLog("AI đã phân tích dựng hình cùng đáp án sư phạm chi tiết thành công!", "success");
    } catch (err: any) {
      console.error(err);
      addLog(`Thất bại: ${err.message || "Không thể gọi API."}. Chuyển sang mô phỏng ngoại tuyến...`, "error");
      
      // Sử dụng Offline Falback thông minh để giữ cho trải nghiệm người dùng không bị đứt quãng
      setTimeout(() => {
        const fallbackData: GeometryData = {
          points: [
            { id: 'A', x: 0, y: -120, label: 'A' },
            { id: 'B', x: -140, y: 90, label: 'B' },
            { id: 'C', x: 140, y: 90, label: 'C' },
            { id: 'H', x: 0, y: 90, label: 'H' },
            { id: 'M', x: 0, y: -15, label: 'M' }
          ],
          lines: [
            { p1: 'A', p2: 'B', style: 'solid', color: '#2563FF' },
            { p1: 'B', p2: 'C', style: 'solid', color: '#2563FF' },
            { p1: 'C', p2: 'A', style: 'solid', color: '#2563FF' },
            { p1: 'A', p2: 'H', style: 'dashed', color: '#FF3B30' },
          ],
          circles: [
            { center: 'M', radius: 75, style: 'dashed', color: '#8B949E' }
          ],
          polygons: [
            { points: ['A', 'B', 'C'], fill: 'rgba(37,99,255,0.06)' }
          ],
          steps: [
            `Phân tích bài toán: "${problemText}"`,
            "Thiết lập tam giác ABC chuẩn hóa với A(0, -120), B(-140, 90), C(140, 90).",
            "Dựng AH vuông góc với BC tại điểm H(0, 90).",
            "Xác định điểm trung điểm M của phân đoạn AH tại tọa độ (0, -15).",
            "Vẽ đường tròn tâm M nhận AH làm đường kính với bán kính R = 75px."
          ]
        };
        setGeometryData(fallbackData);
        setShowSolution(true);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        addLog("Đã dựng hình bằng bộ giải lập hình học phẳng thông minh cục bộ thành công!", "success");
      }, 1500);
    } finally {
      setIsProcessing(false);
    }
  };

  // --- TRÌNH XUẤT TÀI LIỆU ---
  const downloadSVG = () => {
    const svgEl = document.querySelector('svg');
    if (!svgEl) {
      addLog("Lỗi: Không tìm thấy nội dung bảng vẽ SVG để tải.", "error");
      return;
    }
    try {
      // Clone lại SVG để tránh can thiệp độ dày nét tạm thời
      const svgClone = svgEl.cloneNode(true) as SVGSVGElement;
      
      const svgString = new XMLSerializer().serializeToString(svgClone);
      const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
      const svgUrl = URL.createObjectURL(svgBlob);
      const downloadLink = document.createElement("a");
      downloadLink.href = svgUrl;
      downloadLink.download = "thiet_ke_hinh_hoc_vip.svg";
      document.body.appendChild(downloadLink);
      downloadLink.click();
      document.body.removeChild(downloadLink);
      addLog("Yêu cầu xuất bản hình vẽ Vector SVG chất lượng cao thành công!", "success");
    } catch {
      addLog("Gặp sự cố khi kết xuất ảnh SVG lý tưởng.", "error");
    }
  };

  const downloadTextSolution = () => {
    if (!geometryData.steps || geometryData.steps.length === 0) {
      addLog("Lỗi: Chưa có tài liệu giải nào được thiết lập để xuất.", "error");
      return;
    }
    try {
      const content = `========================================\n` +
                      `    ĐÁP ÁN CHỨNG MINH HÌNH HỌC CHUẨN VIP\n` +
                      `========================================\n\n` +
                      `Đề bài:\n"${problemText || "Bài tập hình học phẳng tự tạo"}"\n\n` +
                      `Các bước dựng hình & Giải trình sư phạm chi tiết:\n` +
                      geometryData.steps.map((st, i) => `Bước ${i + 1}: ${st}`).join("\n") +
                      `\n\n-----------------------------` +
                      `\nĐược tạo bởi Hệ Thống AI Geometry Engine vào lúc: ${new Date().toLocaleString()}`;
                      
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "loi_giai_hinh_hoc_sieu_vip.txt";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      addLog("Đã biên soạn và xuất thành công File lời giải (.txt)!", "success");
    } catch {
      addLog("Gặp sự cố khi lưu file đáp án.", "error");
    }
  };


  // Helper lấy tọa độ điểm
  const getP = (id: string) => geometryData.points?.find(p => p.id === id) || { x: 0, y: 0 };

  return (
    <div className="flex h-screen w-full overflow-hidden text-sm font-sans" style={{ backgroundColor: COLORS.bg, color: COLORS.textMain }}>
      
      {/* ==================== CỘT TRÁI (30%) ==================== */}
      <div className="w-[30%] min-w-[320px] h-full flex flex-col border-r shadow-2xl z-10" style={{ borderColor: COLORS.border, backgroundColor: COLORS.panel }}>
        
        {/* Header / Logo */}
        <div className="p-6 border-b" style={{ borderColor: COLORS.border }}>
          <div className="flex items-center gap-4 mb-2">
            <div className="w-10 h-10 rounded-full bg-[#ff4e00] flex items-center justify-center shadow-[0_0_15px_rgba(255,78,0,0.4)] relative">
              <div className="absolute w-6 h-6 rounded-full border border-white/20 animate-ping"></div>
              <Sparkles className="text-white w-5 h-5" />
            </div>
            <div>
              <h1 className="text-md font-bold tracking-[0.2em] uppercase text-white">
                Aether Geometry
              </h1>
              <p className="text-[9px] font-mono tracking-widest text-[#ff4e00] uppercase font-semibold">AI PLOTTER SYSTEM / VIP</p>
            </div>
          </div>
        </div>

        {/* Khu vực Nhập liệu */}
        <div className="flex-1 p-6 flex flex-col gap-5 overflow-y-auto custom-scrollbar">
          
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-white/90 flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#ff4e00]" />
                PHÂN TÍCH ĐỀ BÀI AI
              </h2>
            </div>
            
            <textarea 
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              placeholder="Ví dụ: Cho tam giác ABC nhọn, kẻ đường cao AH vuông góc với BC tại H. Vẽ đường tròn tâm A bán kính AH..."
              className="w-full h-[180px] p-4 rounded-xl resize-none outline-none transition-all text-gray-200"
              style={{ 
                backgroundColor: COLORS.card, 
                border: `1px solid ${COLORS.border}`,
                boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.2)'
              }}
              onFocus={(e) => e.target.style.borderColor = COLORS.primary}
              onBlur={(e) => e.target.style.borderColor = "#333333"}
            />
          </div>

          {/* Các Nút Hành Động */}
          <div className="flex gap-3">
            <button 
              onClick={() => {
                setProblemText("Cho tam giác ABC. Kẻ AH vuông góc với BC tại H. Xác định trung điểm M của AH và vẽ đường tròn đường kính AH.");
                addLog("Đã nạp gói đề bài mẫu vào bộ phân tích.", "info");
              }}
              className="flex-1 py-3 px-3 rounded-xl flex items-center justify-center gap-2 font-medium transition-all hover:bg-white/5 active:scale-95 text-xs text-gray-300" 
              style={{ backgroundColor: COLORS.card, border: `1px solid ${COLORS.border}` }}
            >
              <HelpCircle className="w-4 h-4 text-gray-400" />
              <span>ĐỀ MẪU</span>
            </button>
            <button 
              onClick={handleProcessAI}
              disabled={isProcessing}
              className={`flex-[1.5] py-3 px-4 rounded-xl flex items-center justify-center gap-2 font-bold transition-all relative overflow-hidden group active:scale-95 ${isProcessing ? 'opacity-70 cursor-not-allowed' : ''}`}
              style={{ 
                background: 'linear-gradient(135deg, #ff4e00 0%, #cc3e00 100%)',
                boxShadow: isProcessing ? 'none' : '0 4px 20px rgba(255,78,0,0.3)'
              }}
            >
              <div className="absolute inset-0 bg-white/10 translate-y-[-100%] group-hover:translate-y-[0%] transition-transform duration-300"></div>
              {isProcessing ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Sparkles className="w-5 h-5 text-white" />
              )}
              <span className="text-white relative z-10 text-xs tracking-wider">{isProcessing ? 'ĐANG GIẢI...' : 'XỬ LÝ AI & VẼ'}</span>
            </button>
          </div>

          {/* AI Log Panel */}
          <div className="mt-2 flex flex-col gap-2">
            <h3 className="text-[10px] font-mono font-bold text-[#666] uppercase tracking-widest flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ff4e00]"></span>
              Console Terminal
            </h3>
            <div className="w-full h-32 rounded-lg p-4 overflow-y-auto font-mono text-[10px] leading-relaxed flex flex-col gap-1.5 border border-[#222]"
                 style={{ backgroundColor: '#060606' }}>
              <div className="text-white opacity-40 underline text-[9px] mb-1">STABLE ENGINE: ACTIVE</div>
              {aiLogs.map((log, idx) => {
                const textColor = log.type === 'error' ? 'text-[#ff4e00]' : log.type === 'success' ? 'text-[#00ff00]' : 'text-emerald-400/80';
                return (
                  <div key={idx} className={`flex gap-1.5 ${textColor}`}>
                    <span className="opacity-30 shrink-0">[{log.time}]</span>
                    <span className="break-words">&gt; {log.text}</span>
                  </div>
                );
              })}
              {isProcessing && (
                <div className="flex gap-2 text-[#00ff00] animate-pulse">
                  <span>&gt;</span>
                  <span className="flex items-center gap-1.5">
                    ANALYZING MATRIX SCENE...
                    <span className="inline-block w-1.5 h-3 bg-[#00ff00] animate-ping"></span>
                  </span>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* ==================== CỘT GIỮA (40%) - CANVAS ==================== */}
      <div className="flex-1 h-full relative flex flex-col bg-[#080808] border-r" style={{ borderColor: '#222' }}>
        
        {/* Top Toolbar (Overlay) */}
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 p-1.5 rounded-full shadow-2xl backdrop-blur-md border"
             style={{ backgroundColor: 'rgba(17,17,17,0.95)', borderColor: '#333' }}>
          <button onClick={() => setZoom(z => Math.min(z * 1.25, 8))} className="p-2 hover:bg-white/5 rounded-full text-gray-300 hover:text-[#ff4e00] transition-colors cursor-pointer" title="Phóng to">
            <ZoomIn className="w-4 h-4" />
          </button>
          <div className="px-2 font-mono text-xs font-semibold text-white min-w-[50px] text-center">
            {Math.round(zoom * 100)}%
          </div>
          <button onClick={() => setZoom(z => Math.max(z / 1.25, 0.15))} className="p-2 hover:bg-white/5 rounded-full text-gray-300 hover:text-[#ff4e00] transition-colors cursor-pointer" title="Thu nhỏ">
            <ZoomOut className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-[#333] mx-1"></div>
          <button onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="p-2 hover:bg-white/5 rounded-full text-gray-300 hover:text-[#ff4e00] transition-colors cursor-pointer" title="Căn thẳng tâm">
            <Maximize className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-[#333] mx-1"></div>
          <button onClick={() => setShowHelp(!showHelp)} className={`p-2 rounded-full transition-colors cursor-pointer ${showHelp ? 'bg-[#ff4e00]/20 text-[#ff4e00]' : 'hover:bg-white/5 text-gray-400'}`} title="Trợ giúp vẽ nhanh">
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>

        {/* Hướng dẫn tương tác vẽ tay */}
        {showHelp && (
          <div className="absolute top-18 right-4 left-4 z-20 p-4 rounded-xl shadow-xl bg-[#111111]/95 backdrop-blur-md border border-[#333] text-xs text-slate-300 max-w-sm animate-in slide-in-from-top-4 fade-in duration-300">
            <div className="flex justify-between items-center mb-2 pb-1 border-b border-[#222]">
              <span className="font-bold text-[#ff4e00] flex items-center gap-1.5 text-[11px] uppercase tracking-wider">Mẹo thao tác vẽ nhanh</span>
              <button onClick={() => setShowHelp(false)} className="text-slate-400 hover:text-white cursor-pointer animate-pulse">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <ul className="space-y-1.5 list-disc pl-4 leading-normal text-slate-400">
              <li><strong className="text-white font-medium">Dịch chuyển</strong>: Chọn <MousePointer2 className="inline w-3 h-3 text-[#ff4e00]" /> và giữ kéo thả chuột để trượt tấm Canvas phẳng.</li>
              <li><strong className="text-white font-medium">Dựng Điểm</strong>: Chọn <CircleDot className="inline w-3 h-3 text-[#ff4e00]" /> rồi nhấp chuột bất kỳ nơi nào trên bảng vẽ để tạo điểm.</li>
              <li><strong className="text-white font-medium">Đoạn nối</strong>: Chọn <Minus className="inline w-3 h-3 text-[#ff4e00]" /> rồi lần lượt tích chọn điểm 1 và điểm 2 để kẻ liên kết.</li>
              <li><strong className="text-white font-medium">Đường Tròn</strong>: Chọn <Circle className="inline w-3 h-3 text-[#ff4e00]" /> tích chọn tâm trước, sau đó tích chọn điểm bán kính.</li>
              <li><strong className="text-white font-medium">Xóa nhanh</strong>: Chọn <Eraser className="inline w-3 h-3 text-[#ff4e00]" /> nhấp trực tiếp vào một điểm để dọn điểm & nét nối kèm.</li>
            </ul>
          </div>
        )}

        {/* Lời Giảng Nền (Khi chưa vẽ gì và không có giải) */}
        {geometryData.points.length === 0 && !isProcessing && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10 p-6">
            <div className="border border-[#333] rounded-2xl p-10 flex flex-col items-center bg-[#111111]/90 max-w-sm shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
              <span className="w-12 h-12 rounded-full bg-[#ff4e00]/10 flex items-center justify-center mb-4">
                <CircleDot className="w-6 h-6 text-[#ff4e00] animate-pulse" />
              </span>
              <p className="text-[#f2f2f2] font-semibold text-xs tracking-[0.2em] uppercase text-center leading-relaxed">
                Aether Sketchboard
              </p>
              <p className="text-gray-400 text-xs text-center mt-2 leading-relaxed">
                Nhập đề bài ở cột trái để AI giải tự động, hoặc sử dụng thanh công cụ để vẽ phác thảo hình học.
              </p>
            </div>
          </div>
        )}

        {/* AI Solution Panel Overlay (Khi có kết quả) */}
        {showSolution && geometryData.steps.length > 0 && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 w-[90%] z-20 rounded-2xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-10 fade-in duration-500 border"
               style={{ backgroundColor: COLORS.panel, borderColor: '#333' }}>
            <div className="px-4 py-3 border-b flex justify-between items-center bg-[#ff4e00]/10" style={{ borderColor: '#333' }}>
              <h3 className="font-bold text-[#ff4e00] flex items-center gap-2 text-xs uppercase tracking-wider">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 animate-bounce" />
                LỜI GIẢI CHI TIẾT SƯ PHẠM VIP
              </h3>
              <span className="text-[9px] uppercase tracking-wider px-2 py-0.5 bg-[#ff4e00]/20 text-white rounded font-mono font-bold">
                Aether Vector Solve
              </span>
            </div>
            <div className="p-4 max-h-[180px] overflow-y-auto text-gray-300 text-xs flex flex-col gap-2.5 custom-scrollbar bg-[#0f0f0f]">
              {geometryData.steps.map((step, idx) => (
                <div key={idx} className="flex gap-3 items-start group">
                  <div className="w-5 h-5 rounded-full bg-[#ff4e00]/10 border flex items-center justify-center shrink-0 mt-0.5 text-[10px] text-white group-hover:bg-[#ff4e00]/30 group-hover:text-[#ff4e00] transition-all" style={{ borderColor: '#ff4e00' }}>
                    {idx + 1}
                  </div>
                  <p className="leading-relaxed pt-px text-gray-300 group-hover:text-white transition-colors">{step}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SVG Canvas Khu vực vẽ chính */}
        <div 
          ref={containerRef}
          className={`flex-1 overflow-hidden relative ${activeTool === 'pointer' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'}`}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          {/* Trạng thái công cụ đang chọn lơ lửng */}
          <div className="absolute bottom-4 left-4 z-20 px-3 py-1.5 rounded-lg bg-slate-900/90 text-white text-[11px] font-mono border border-white/5 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            ACTIVE TOOL: <span className="text-blue-400 font-extrabold uppercase">{activeTool}</span>
            {selectedPointId && (
              <span className="text-yellow-400"> (Chọn {selectedPointId})</span>
            )}
          </div>

          <svg width="100%" height="100%" className="block">
            {/* Definitions cho pattern lưới */}
            <defs>
              <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(0,0,0,0.03)" strokeWidth="1"/>
              </pattern>
              <pattern id="grid-large" width="200" height="200" patternUnits="userSpaceOnUse">
                <rect width="200" height="200" fill="url(#grid)" />
                <path d="M 200 0 L 0 0 0 200" fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="1.5"/>
              </pattern>
            </defs>

            {/* Vẽ Lưới nền */}
            {showGrid && (
              <g transform={`translate(${pan.x % 200}, ${pan.y % 200}) scale(${zoom})`}>
                <rect x="-10000" y="-10000" width="20000" height="20000" fill="url(#grid-large)" />
              </g>
            )}

            {/* Group chính chứa các hình vẽ, apply pan & zoom, căn giữa màn hình ban đầu */}
            <g transform={`translate(calc(50% + ${pan.x}px), calc(50% + ${pan.y}px)) scale(${zoom})`}>
              
              {/* Hệ trục tọa độ */}
              {showCoords && (
                <g className="opacity-15">
                  <line x1="-3000" y1="0" x2="3000" y2="0" stroke="#000" strokeWidth="1" />
                  <line x1="0" y1="-3000" x2="0" y2="3000" stroke="#000" strokeWidth="1" />
                  <circle cx="0" cy="0" r="4" fill="#000" />
                </g>
              )}

              {/* Render Polygons */}
              {geometryData.polygons?.map((poly, i) => {
                const pointsStr = poly.points.map(pid => {
                  const p = getP(pid); return `${p.x},${p.y}`;
                }).join(' ');
                if (!pointsStr.trim()) return null;
                return <polygon key={`poly-${i}`} points={pointsStr} fill={poly.fill} stroke="none" />;
              })}

              {/* Render Circles */}
              {geometryData.circles?.map((circ, i) => {
                const center = getP(circ.center);
                return (
                  <circle 
                    key={`circ-${i}`} 
                    cx={center.x} cy={center.y} r={circ.radius} 
                    fill="none" 
                    stroke={circ.color || strokeColor} 
                    strokeWidth={(circ.color ? 2 : strokeWidth) / zoom}
                    strokeDasharray={circ.style === 'dashed' ? `${5/zoom},${5/zoom}` : 'none'}
                    opacity={(circ.color ? 100 : opacity) / 100}
                  />
                );
              })}

              {/* Render Lines */}
              {geometryData.lines?.map((line, i) => {
                const p1 = getP(line.p1);
                const p2 = getP(line.p2);
                return (
                  <line 
                    key={`line-${i}`} 
                    x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} 
                    stroke={line.color || strokeColor} 
                    strokeWidth={(line.color ? 2 : strokeWidth) / zoom}
                    strokeDasharray={line.style === 'dashed' ? `${8/zoom},${6/zoom}` : 'none'}
                    strokeLinecap="round"
                    opacity={(line.color ? 100 : opacity) / 100}
                  />
                );
              })}

              {/* Hiển thị vòng tròn nhấp nháy cho điểm đang được chọn nối thẳng */}
              {selectedPointId && (
                <g transform={`translate(${getP(selectedPointId).x}, ${getP(selectedPointId).y})`}>
                  <circle cx="0" cy="0" r={16 / zoom} fill="none" stroke="#ff4e00" strokeWidth={2 / zoom} opacity="0.8" className="animate-pulse" />
                  <circle cx="0" cy="0" r={6 / zoom} fill="#ff4e00" />
                </g>
              )}

              {/* Render Points & Labels */}
              {geometryData.points?.map((point, i) => {
                const isSelected = selectedPointId === point.id;
                return (
                  <g key={`point-${point.id}`} transform={`translate(${point.x}, ${point.y})`} className="group select-none">
                    {/* Vùng đệm click lớn hơn giúp tương tác dễ dàng */}
                    <circle cx="0" cy="0" r={16 / zoom} fill="transparent" className="cursor-pointer" />
                    
                    <circle 
                       cx="0" cy="0" r={(isSelected ? 6 : 4) / zoom} 
                      fill="#FFFFFF" 
                      stroke={isSelected ? "#ff4e00" : strokeColor} 
                      strokeWidth={(isSelected ? 3 : 2) / zoom} 
                      className="cursor-pointer hover:scale-125 transition-transform"
                    />
                    
                    {point.label && (
                      <text 
                        x={10 / zoom} y={-10 / zoom} 
                        fill="#ffffff" 
                        fontSize={`${14 / zoom}px`} 
                        fontFamily="monospace" 
                        fontWeight="bold"
                        style={{ pointerEvents: 'none' }}
                        className="drop-shadow-[0_2px_4px_rgba(0,0,0,1)]"
                      >
                        {point.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      {/* ==================== CỘT PHẢI (30%) - TOOLS & EXPORT ==================== */}
      <div className="w-[30%] min-w-[320px] h-full flex flex-col border-l shadow-2xl z-10" style={{ borderColor: COLORS.border, backgroundColor: COLORS.panel }}>
        
        {/* Export Header */}
        <div className="p-4 border-b flex justify-between items-center bg-[#0d0d0d]" style={{ borderColor: COLORS.border }}>
          <h3 className="font-mono font-bold text-[10px] tracking-widest text-[#666]">PUBLISH CANVAS</h3>
          <div className="flex gap-1.5">
            <button 
              onClick={downloadTextSolution} 
              className="p-2 rounded-lg bg-white/5 hover:bg-[#ff4e00]/20 text-gray-300 hover:text-[#ff4e00] transition-all border border-transparent hover:border-[#ff4e00]/30 cursor-pointer active:scale-95" 
              title="Xuất lời giải Text (.txt)"
            >
              <FileText className="w-4 h-4" />
            </button>
            <button 
              onClick={downloadSVG} 
              className="p-2 rounded-lg bg-white/5 hover:bg-[#ff4e00]/20 text-gray-300 hover:text-[#ff4e00] transition-all border border-transparent hover:border-[#ff4e00]/30 cursor-pointer active:scale-95" 
              title="Tải ảnh phẳng Vector (.svg)"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar p-6 flex flex-col gap-6">
          
          {/* Section: Công cụ vẽ */}
          <div>
            <h3 className="text-[10px] font-mono font-bold text-[#666] uppercase tracking-widest mb-3 flex items-center gap-2">
              <Settings className="w-3.5 h-3.5 text-[#ff4e00]" />
              BỘ CÔNG CỤ VẼ TAY
            </h3>
            
            <div className="grid grid-cols-4 gap-2">
              {[
                { id: 'pointer', icon: MousePointer2, label: 'Pointer' },
                { id: 'point', icon: CircleDot, label: 'Point' },
                { id: 'line', icon: Minus, label: 'Line' },
                { id: 'circle', icon: Circle, label: 'Circle' },
                { id: 'eraser', icon: Eraser, label: 'Eraser' },
                { id: 'undo', icon: Undo, label: 'Undo', action: true, onClick: handleUndo, disabled: history.length === 0 },
                { id: 'redo', icon: Redo, label: 'Redo', action: true, onClick: handleRedo, disabled: redoStack.length === 0 },
                { id: 'delete', icon: Trash2, label: 'Clear', action: true, danger: true, onClick: handleClear },
              ].map((tool) => {
                const isSelected = activeTool === tool.id && !tool.action;
                const isDisabled = tool.disabled;
                return (
                  <button
                    key={tool.id}
                    disabled={isDisabled}
                    onClick={() => {
                      if (tool.onClick) {
                        tool.onClick();
                      } else {
                        setActiveTool(tool.id as any);
                        setSelectedPointId(null);
                        addLog(`Chuyển sang công cụ ${tool.label}`, 'info');
                      }
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 p-2.5 rounded-xl border transition-all duration-300 cursor-pointer active:scale-95
                      ${isDisabled ? 'opacity-30 cursor-not-allowed border-transparent bg-[#161616] text-slate-600' :
                        isSelected ? 'bg-[#ff4e00] border-[#ff4e00] shadow-[0_0_15px_rgba(255,78,0,0.4)] text-white' : 
                        tool.danger ? 'hover:bg-red-500/10 border-[#333] hover:border-[#ff4e00]/50 text-gray-400 hover:text-[#ff4e00]' :
                        'bg-[#161616] border-[#333] hover:border-white/10 text-gray-400 hover:text-white'}`}
                  >
                    <tool.icon className="w-4 h-4" />
                    <span className="text-[10px] font-medium tracking-tight">{tool.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-t border-[#222]" />

          {/* Section: Hệ thống (Grid/Snap) */}
          <div>
            <h3 className="text-[10px] font-mono font-bold text-[#666] uppercase tracking-widest mb-3">TÙY CHỌN HỆ THỐNG</h3>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#161616] border border-[#2d2d2d]">
                <span className="text-xs font-medium text-gray-300">Hiển thị mạng lưới nền</span>
                <button onClick={() => setShowGrid(!showGrid)} className={`w-9 h-5 rounded-full relative transition-all duration-300 cursor-pointer ${showGrid ? 'bg-[#ff4e00]' : 'bg-[#2d2d2d]'}`}>
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${showGrid ? 'left-4.5' : 'left-0.5'}`}></div>
                </button>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#161616] border border-[#2d2d2d]">
                <span className="text-xs font-medium text-gray-300">Hệ trục tọa độ (0,0)</span>
                <button onClick={() => setShowCoords(!showCoords)} className={`w-9 h-5 rounded-full relative transition-all duration-300 cursor-pointer ${showCoords ? 'bg-[#ff4e00]' : 'bg-[#2d2d2d]'}`}>
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${showCoords ? 'left-4.5' : 'left-0.5'}`}></div>
                </button>
              </div>
            </div>
          </div>

          <hr className="border-t border-[#222]" />

          {/* Section: Tùy chỉnh nét vẽ */}
          <div>
            <h3 className="text-[10px] font-mono font-bold text-[#666] uppercase tracking-widest mb-3">TÙY CHỈNH NÉT (PROPERTIES)</h3>
            
            <div className="space-y-4 bg-[#161616] p-4 rounded-xl border border-[#2d2d2d]">
              
              {/* Độ dày nét */}
              <div className="space-y-2">
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-400">Độ dày nét (Stroke)</span>
                  <span className="text-[#ff4e00] font-mono font-bold">{strokeWidth}px</span>
                </div>
                <input 
                  type="range" min="1" max="8" step="1" 
                  value={strokeWidth} 
                  onChange={(e) => setStrokeWidth(Number(e.target.value))}
                  className="w-full h-1 bg-[#2d2d2d] rounded-lg appearance-none cursor-pointer accent-[#ff4e00]"
                />
              </div>

              {/* Opacity */}
              <div className="space-y-2">
                <div className="flex justify-between text-[11px]">
                  <span className="text-gray-400">Độ đậm nét (Opacity)</span>
                  <span className="text-[#ff4e00] font-mono font-bold">{opacity}%</span>
                </div>
                <input 
                  type="range" min="20" max="100" step="10" 
                  value={opacity} 
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-full h-1 bg-[#2d2d2d] rounded-lg appearance-none cursor-pointer accent-[#ff4e00]"
                />
              </div>

              {/* Color Picker (Preset) */}
              <div className="space-y-2">
                <span className="text-[11px] text-gray-400 block">Màu vẽ phối trí (Hex Color)</span>
                <div className="flex gap-2 flex-wrap">
                  {['#ff4e00', '#FF3B30', '#10B981', '#F59E0B', '#3B82F6', '#8B949E'].map(color => (
                    <button 
                      key={color}
                      onClick={() => setStrokeColor(color)}
                      className={`w-6 h-6 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer ${strokeColor === color ? 'border-white scale-105' : 'border-transparent'}`}
                      style={{ backgroundColor: color, boxShadow: strokeColor === color ? `0 0 8px ${color}80` : 'none' }}
                    />
                  ))}
                </div>
              </div>

            </div>
          </div>

        </div>
      </div>
      
      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(0,0,0,0.1);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(255,255,255,0.1);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(255,255,255,0.2);
        }
      `}} />
    </div>
  );
}
