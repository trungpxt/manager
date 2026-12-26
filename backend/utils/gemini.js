import { GoogleGenAI } from '@google/genai';

let cachedClient = null;

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Chưa cấu hình khóa dịch vụ đọc ảnh/PDF scan trên máy chủ. Các tệp PDF văn bản (như VietSchool), Excel và Word dạng bảng vẫn hoạt động bình thường.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    docType: {
      type: 'string',
      description: 'Must be either "students" (student roster) or "violations" (violation/reward table).',
    },
    className: { type: 'string', description: 'Detected class name such as 12A30, or empty string.' },
    teacherName: { type: 'string', description: 'Detected homeroom teacher name, or empty string.' },
    students: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          fullName: { type: 'string' },
          username: { type: 'string' },
          password: { type: 'string' },
          studentCode: { type: 'string' },
          team: { type: 'string' },
          gender: { type: 'string' },
          className: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['fullName'],
      },
    },
    violations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          studentName: { type: 'string' },
          className: { type: 'string' },
          teacherName: { type: 'string' },
          ruleName: { type: 'string' },
          date: { type: 'string', description: 'ISO YYYY-MM-DD or dd/MM/yyyy' },
          pointsHK: { type: 'number', description: 'Signed points for conduct (Điểm HK), e.g. -2 or 2' },
          pointsTD: { type: 'number', description: 'Signed points for emulation (Điểm TĐ), e.g. -2 or 2' },
          note: { type: 'string' },
        },
        required: ['studentName', 'ruleName', 'pointsHK'],
      },
    },
  },
  required: ['docType'],
};

/**
 * Use server-side Gemini (gemini-helium via Interactions API) to extract structured
 * student roster or violation/reward rows from an image or scanned PDF.
 */
export async function extractTableWithGemini({ buffer, mimeType, fileName = '' }) {
  const ai = getClient();
  const base64Data = buffer.toString('base64');
  const isPdf = mimeType === 'application/pdf';

  const systemInstruction = `Bạn là bộ trích xuất dữ liệu bảng học đường Việt Nam chính xác tuyệt đối.
Hãy đọc toàn bộ bảng trong tệp đính kèm (${fileName}) và xác định:
- docType = "students" nếu đây là danh sách học sinh (các cột như Họ và tên, Tên đăng nhập, Mật khẩu, Lớp, Mã HS, Tổ, Giới tính).
- docType = "violations" nếu đây là bảng thống kê vi phạm / khen thưởng (các cột như STT, Họ tên, Lớp, Chủ nhiệm, Vi phạm - Khen thưởng, Ngày, Điểm HK, Điểm TĐ, Ghi chú).
Trả về JSON đúng schema, giữ nguyên dấu tiếng Việt chính xác, không bịa dòng, bỏ qua dòng "Tổng:".
Nếu là lỗi vi phạm thì pointsHK và pointsTD là số âm (ví dụ -1, -2, -3). Nếu khen thưởng thì số dương.`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: [
      {
        type: isPdf ? 'document' : 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: 'Hãy trích xuất đầy đủ mọi dòng dữ liệu trong bảng thành JSON theo schema đã khai báo.',
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXTRACTION_SCHEMA,
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Không trích xuất được dữ liệu từ tệp này. Hãy thử ảnh rõ nét hơn hoặc dùng tệp PDF/Excel gốc.');
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Dữ liệu trả về từ trình nhận diện không đúng định dạng JSON.');
  }
  return parsed;
}

/**
 * Use server-side Gemini for irregular Word text that cannot be parsed by deterministic HTML table rules.
 */
export async function extractTextTableWithGemini(plainText, fileName = '') {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `Bạn là bộ trích xuất dữ liệu bảng học đường Việt Nam. Hãy phân tích nội dung văn bản trích từ tệp ${fileName} và trả về JSON đúng schema (docType là "students" hoặc "violations"). Giữ nguyên dấu tiếng Việt.`,
    input: plainText.slice(0, 28000),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EXTRACTION_SCHEMA,
    },
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Không nhận diện được bảng trong tài liệu Word.');
  }
  return JSON.parse(text);
}
