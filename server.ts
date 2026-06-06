import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-initialized Gemini API client
let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error("Hệ thống chưa cấu hình GEMINI_API_KEY. Vui lòng cấu hình trong tab Settings > Secrets.");
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiClient;
}

// REST API for geometry analyzing and solving
app.post("/api/solve-geometry", async (req, res) => {
  const { problemText } = req.body;
  if (!problemText || typeof problemText !== "string") {
    return res.status(400).json({ error: "Yêu cầu cung cấp đề bài hợp lệ." });
  }

  try {
    const ai = getAiClient();
    const prompt = `Hãy giải bài toán hình học sau và đề xuất tọa độ 2D thích hợp để dựng hình tự động trên Canvas SVG tỷ lệ 1:1:
"${problemText}"

Hướng dẫn dựng hình và chia tỷ lệ:
1. Gốc tọa độ ranh giới trung tâm là (0,0). Hệ tọa độ có phạm vi hiển thị hợp lý từ [-180, 180] cho cả trục x và y.
2. Hãy chuẩn hóa các điểm sao cho chúng cân đối, không được quá xát nhau hoặc tràn vạch. Ví dụ: một tam giác nhọn ABC có thể dựng bằng: A(0, -120), B(-140, 80), C(140, 80).
3. Nếu bài toán nhắc đến đường cao AH, hãy xác định H nằm trên BC sao cho AH vuông góc BC chính xác.
4. Xác định tất cả các mối quan hệ đường nối thẳng (lines), đường tròn (circles nếu có) và các phủ đa giác (polygons nếu có để làm sáng rõ vùng hình học với màu mờ mờ).
5. Hãy viết các bước chứng minh hoặc dựng hình chi tiết bằng tiếng Việt trong mảng 'steps' theo phong cách sư phạm chuẩn mực, mạch lạc, chính xác về mặt toán học.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        systemInstruction: "Bạn là một chuyên gia hình học và trợ lý giải toán cao cấp. Nhiệm vụ của bạn là nhận đề bài hình học từ người dùng, biểu diễn bài toán bằng các điểm (ID duy nhất và tọa độ (x, y)), các đường thẳng, đường tròn, và đa giác trên hệ trục trực quan SVG cân đối, đồng thời biên soạn lời giải chi tiết sư phạm bằng tiếng Việt chuẩn.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            points: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING, description: "Ký hiệu điểm duy nhất, ví dụ 'A', 'B', 'C', 'H'." },
                  x: { type: Type.NUMBER, description: "Tọa độ X (số nguyên hoặc thực) từ [-170, 170] so với trung tâm." },
                  y: { type: Type.NUMBER, description: "Tọa độ Y (số nguyên hoặc thực) từ [-170, 170] so với trung tâm." },
                  label: { type: Type.STRING, description: "Nhãn hiển thị cho điểm (thường trùng với id)." }
                },
                required: ["id", "x", "y"]
              }
            },
            lines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  p1: { type: Type.STRING, description: "ID điểm thứ nhất." },
                  p2: { type: Type.STRING, description: "ID điểm thứ hai." },
                  style: { type: Type.STRING, description: "Kiểu đường thẳng: 'solid' hoặc 'dashed'." },
                  color: { type: Type.STRING, description: "Màu hex cho đường thẳng, ví dụ '#2563FF' hoặc '#FF3B30'." }
                },
                required: ["p1", "p2"]
              }
            },
            circles: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  center: { type: Type.STRING, description: "ID của tâm đường tròn." },
                  radius: { type: Type.NUMBER, description: "Bán kính của đường tròn trong SVG phẳng." },
                  style: { type: Type.STRING, description: "Kiểu nét: 'solid' hoặc 'dashed'." },
                  color: { type: Type.STRING, description: "Màu nét đường tròn." }
                },
                required: ["center", "radius"]
              }
            },
            polygons: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  points: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING, description: "Danh sách ID các điểm theo thứ tự tạo đa giác, ví dụ ['A', 'B', 'C']." }
                  },
                  fill: { type: Type.STRING, description: "Màu phủ đa giác định dạng RGBA có độ mờ nhẹ, ví dụ 'rgba(37,99,255,0.05)'." }
                },
                required: ["points", "fill"]
              }
            },
            steps: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "Mảng các chuỗi biểu diễn lời giải, phân tích toán học sư phạm hoặc các bước dựng hình cực kỳ mạch lạc và chi tiết."
            }
          },
          required: ["points", "lines", "steps"]
        }
      }
    });

    const resultText = response.text;
    if (!resultText) {
      throw new Error("Không nhận được dữ liệu phân tích từ Gemini API.");
    }

    const geometryData = JSON.parse(resultText);
    res.json(geometryData);
  } catch (error: any) {
    console.error("Lỗi phân tích hình học:", error);
    res.status(500).json({ error: error.message || "Có lỗi xảy ra trong quá trình gọi AI xử lý bài toán." });
  }
});

// Setup dev and production servers
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server is running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
