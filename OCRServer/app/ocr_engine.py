import os
import re
from threading import Lock

import cv2
import numpy as np
import paddle
from paddleocr import PaddleOCR
from PIL import Image

from vietocr.tool.predictor import Predictor
from vietocr.tool.config import Cfg


#TODO Giới hạn luồng CPU
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "4")
os.environ.setdefault("NUMEXPR_NUM_THREADS", "4")
os.environ.setdefault("PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK", "True")

cv2.setNumThreads(2)


class OCREngine:
    # TODO Khởi tạo OCR engine
    def __init__(self):
        # Set đồng bộ
        self.lock = Lock()

        self.use_gpu = os.getenv("OCR_USE_GPU", "false").lower() == "true"
        self.use_vietocr = os.getenv("OCR_USE_VIETOCR", "true").lower() == "true"

        self.device = self._detect_device()

        if self.device == "gpu":
            paddle.device.set_device("gpu:0")
        else:
            paddle.device.set_device("cpu")

        #Load model OCR
        self.paddle_ocr = PaddleOCR(
            lang="vi",
            use_textline_orientation=True
        )

        self.vietocr = None
        if self.use_vietocr:
            self.vietocr = self._load_vietocr()

        print("[OCR] Engine initialized")
        print(f"[OCR] Device: {self.device}")
        print(f"[OCR] VietOCR enabled: {self.use_vietocr}")

    #TODO Phát hiện thiết bị (GPU nếu có và cấu hình cho phép, ngược lại CPU)
    def _detect_device(self) -> str:
        """
        Phát hiện thiết bị (GPU nếu có và cấu hình cho phép), ngược lại dùng CPU
        """
        if not self.use_gpu:
            return "cpu"

        try:
            if paddle.device.is_compiled_with_cuda():
                return "gpu"
        except Exception as e:
            print(f"[OCR] GPU unavailable, fallback CPU: {e}")

        return "cpu"

    # TODO Load model VietOCR
    def _load_vietocr(self):
        """Load model VietOCR
        <Load config> => <Chỉnh config> => <tạo predictor> => return model
        """
        config = Cfg.load_config_from_name("vgg_transformer")

        config["cnn"]["pretrained"] = False
        config["device"] = "cpu"
        config["predictor"]["beamsearch"] = False

        return Predictor(config)

    # TODO Thông tin về engine, để API /info trả về
    def info(self):
        return {
            "device": self.device,
            "use_gpu_config": self.use_gpu,
            "use_vietocr": self.use_vietocr,
            "strategy": "paddle_detect_paddle_recognize_vietocr_selective_fix"
        }

    # TODO Resize ảnh
    def resize_image(self, image: np.ndarray, max_width: int) -> np.ndarray:
        h, w = image.shape[:2]

        if w <= max_width:
            return image

        ratio = max_width / w
        new_h = int(h * ratio)

        return cv2.resize(
            image,
            (max_width, new_h),
            interpolation=cv2.INTER_AREA
        )

    # Xử lý nhẹ
    def preprocess_detect_light(self, image: np.ndarray) -> np.ndarray:
        image = self.resize_image(image, max_width=1600)

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        # Tăng tương phản 10%, tăng sáng 2 đv
        gray = cv2.convertScaleAbs(gray, alpha=1.10, beta=2)

        return cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)

    # Fallback khi ảnh mờ tối
    def preprocess_detect_medium(self, image: np.ndarray) -> np.ndarray:
        image = self.resize_image(image, max_width=1800)

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

        # Dùng kỹ thuật CLAHE
        clahe = cv2.createCLAHE(
            clipLimit=1.4,
            tileGridSize=(8, 8)
        )
        gray = clahe.apply(gray)

        gray = cv2.convertScaleAbs(gray, alpha=1.06, beta=2)

        return cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)

    # TODO Format output
    def parse_paddle_result(self, result):
        """
        Chuẩn hoá output về cùng 1 format
        """
        if not result or result == [None]:
            return []

        rows = []
        first = result[0]

        # Json
        if hasattr(first, "json"):
            data = first.json

            if callable(data):
                data = data()

            if isinstance(data, dict):
                data = data.get("res", data)

            rows.extend(self._extract_rows_from_dict(data))

        # Dict format
        elif isinstance(first, dict):
            data = first.get("res", first)
            rows.extend(self._extract_rows_from_dict(data))

        # Old nested list format
        elif isinstance(first, list):
            for line in first:
                if not line or len(line) < 2:
                    continue

                bbox = line[0]
                rec_info = line[1]

                if not isinstance(rec_info, (list, tuple)) or len(rec_info) < 2:
                    continue

                text = str(rec_info[0]).strip()
                confidence = float(rec_info[1])

                if not text:
                    continue

                if hasattr(bbox, "tolist"):
                    bbox = bbox.tolist()

                rows.append({
                    "text": text,
                    "confidence": confidence,
                    "bbox": bbox
                })

        return rows

    def _extract_rows_from_dict(self, data):
        if not isinstance(data, dict):
            return []

        texts = data.get("rec_texts", []) # danh sách text
        scores = data.get("rec_scores", []) # danh sách confidence tương ứng
        boxes = data.get("rec_polys", []) # danh sách bounding box tương ứng

        rows = []

        for i, text in enumerate(texts):
            text = str(text).strip()

            if not text:
                continue

            confidence = float(scores[i]) if i < len(scores) else 0.0
            bbox = boxes[i] if i < len(boxes) else []

            if hasattr(bbox, "tolist"):
                bbox = bbox.tolist()

            rows.append({
                "text": text,
                "confidence": confidence,
                "bbox": bbox
            })

        return rows

    # TODO Crop ảnh theo bbox, đưa vào VietOCR
    def crop_by_bbox(
        self,
        image: np.ndarray,
        bbox, #Vùng chữ được phát hiện
        padding_x: int = 10,
        padding_top: int = 18,
        padding_bottom: int = 12
    ):
        """Cắt ảnh theo bbox đưa vào VietOCR"""
        if not bbox or len(bbox) < 4:
            return None

        try:

            pts = np.array(bbox).astype(np.int32)

            x_min = max(int(np.min(pts[:, 0])) - padding_x, 0)
            y_min = max(int(np.min(pts[:, 1])) - padding_top, 0)
            x_max = min(int(np.max(pts[:, 0])) + padding_x, image.shape[1])
            y_max = min(int(np.max(pts[:, 1])) + padding_bottom, image.shape[0])

            if x_max <= x_min or y_max <= y_min:
                return None

            crop = image[y_min:y_max, x_min:x_max]

            if crop.size == 0:
                return None

            crop = self.prepare_crop_for_vietocr(crop)
            return crop

        except Exception as e:
            print(f"[OCR] crop_by_bbox failed: {e}")
            return None

    def prepare_crop_for_vietocr(self, crop: np.ndarray) -> np.ndarray:
        """Tối ưu ảnh crop"""
        h, w = crop.shape[:2]

        if h <= 0 or w <= 0:
            return crop

        # Nếu dòng chữ quá thấp
        target_h = 56
        if h < target_h:
            scale = target_h / h
            new_w = max(int(w * scale), w)
            crop = cv2.resize(
                crop,
                (new_w, target_h),
                interpolation=cv2.INTER_CUBIC
            )

        # Nếu crop vẫn quá nhỏ theo chiều ngang, phóng nhẹ
        h, w = crop.shape[:2]
        if w < 220:
            crop = cv2.resize(
                crop,
                None,
                fx=1.35,
                fy=1.35,
                interpolation=cv2.INTER_CUBIC
            )

        # Tăng sáng nhẹ nếu crop tối
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        mean_val = float(np.mean(gray))

        if mean_val < 120:
            crop = cv2.convertScaleAbs(crop, alpha=1.08, beta=8)

        return crop

    # Chạy VietOCR nhận diện lại dòng chữ đã crop
    def recognize_with_vietocr(self, crop: np.ndarray) -> str:
        """Đưa ảnh crop vào VietOCR để đọc text"""
        if self.vietocr is None:
            return ""

        try:
            # Convert sang RGB
            rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
            pil_img = Image.fromarray(rgb)

            text = self.vietocr.predict(pil_img)

            return self.clean_text(str(text).strip())

        except Exception as e:
            print(f"[VietOCR] recognize failed: {e}")
            return ""

    # TODO Clean text
    def clean_text(self, text: str) -> str:
        """
        Lọc text
        """
        if not text:
            return ""

        text = text.replace("\u200b", "")
        text = text.replace("\ufeff", "")
        text = re.sub(r"\s+", " ", text).strip()

        return text

    # Kiểm tra text có dấu tiếng việt k
    def has_vietnamese_mark(self, text: str) -> bool:
        """Kiểm tra text có dấu tiếng việt k"""
        marks = (
            "ăâđêôơư"
            "áàảãạấầẩẫậắằẳẵặ"
            "éèẻẽẹếềểễệ"
            "íìỉĩị"
            "óòỏõọốồổỗộớờởỡợ"
            "úùủũụứừửữự"
            "ýỳỷỹỵ"
        )
        return any(ch in text.lower() for ch in marks)
    
    def looks_like_broken_vietnamese_text(self, text: str) -> bool:
        """
        Phát hiện các dòng chữ tiếng Việt có khả năng bị OCR sai/mất dấu.
        Ví dụ: PHIU, TN HÀNG, THÀNH TIN, KHN LANH, TÖNG CÔNG, XIN CM ON...
        """
        if not text:
            return False

        t = self.clean_text(text)
        upper = t.upper()

        # Bỏ qua dòng tiền, số, mã
        if self.looks_like_money_or_code(t):
            return False

        letters = sum(ch.isalpha() for ch in t)
        digits = sum(ch.isdigit() for ch in t)

        # Nếu có nhiều số thì không coi là text tiếng Việt cần sửa
        if digits > 0:
            return False

        if letters < 3:
            return False

        suspicious_tokens = [
            "PHIU", "TN ", "TIN", "KHN", "TONG", "TÖNG",
            "CM ON", "GP LI", "NGUYN", "HNG", "Nưc", "Hinh th?c"
        ]

        if any(token.upper() in upper for token in suspicious_tokens):
            return True

        # Dòng toàn chữ in hoa, dài nhưng thiếu dấu tiếng Việt
        if len(t) >= 6 and upper == t and not self.has_vietnamese_mark(t):
            return True

        return False

    def looks_like_money_or_code(self, text: str) -> bool:
        if not text:
            return False

        t = self.clean_text(text)

        if not t:
            return False

        letters = sum(ch.isalpha() for ch in t)
        digits = sum(ch.isdigit() for ch in t)
        # Dòng toàn số/ ký tự
        if re.fullmatch(r"[0-9\s.,:/\-]+", t):
            return True

        if re.fullmatch(r"[0-9\s.,:/\-]+(k|K|đ|d|vnd|VND)", t):
            return True
        
        if len(t) <= 5 and digits > 0 and letters <= 2:
            return True
        
        if letters >= 3:
            return False
        
        return False
    
    def has_letters_and_digits(self, text: str) -> bool:
        """
        Kiểm tra dòng có cả chữ và số hay không.
        """
        if not text:
            return False

        t = self.clean_text(text)

        has_letter = any(ch.isalpha() for ch in t)
        has_digit = any(ch.isdigit() for ch in t)

        return has_letter and has_digit
    
    # TODO Quyết định có cần dùng VietOCR k
    def should_try_vietocr(self, paddle_text: str, paddle_confidence: float) -> bool:
        text = self.clean_text(paddle_text)

        if not text:
            return False

        if self.looks_like_money_or_code(text):
            return False

        letters = sum(ch.isalpha() for ch in text)
        if self.looks_like_broken_vietnamese_text(text):
            return True
        if self.has_letters_and_digits(text):
            if paddle_confidence < 0.88:
                return True

            if letters >= 3 and not self.has_vietnamese_mark(text):
                return True
            
        if paddle_confidence < 0.88:
            return True

        # Dòng chữ dài nhưng không có dấu tiếng Việt, có khả năng mất dấu
        if len(text) >= 6 and not self.has_vietnamese_mark(text):
            return True

        # Dòng chứa nhiều chữ cái
        if letters >= 5 and paddle_confidence < 0.95:
            return True

        return False

    # Quyết định có thay kết quả bằng VietOCR k
    def should_use_vietocr_text(
        self,
        paddle_text: str,
        viet_text: str,
        paddle_confidence: float
    ) -> bool:
        """
        Quy tắc chọn VietOCR:
        - Không thay dòng tiền/mã
        - Không thay nếu VietOCR quá khác độ dài
        - Ưu tiên VietOCR khi nó có dấu tiếng Việt tốt hơn
        """
        paddle_text = self.clean_text(paddle_text)
        viet_text = self.clean_text(viet_text)

        if not viet_text:
            return False

        if len(viet_text) < 2:
            return False

        if self.looks_like_money_or_code(paddle_text):
            return False

        if self.looks_like_money_or_code(viet_text) and not self.looks_like_money_or_code(paddle_text):
            return False

        # Nếu VietOCR sinh ra text quá lệch độ dài thì không tin
        if paddle_text:
            if len(viet_text) > len(paddle_text) * 2.2:
                return False

            if len(viet_text) < len(paddle_text) * 0.45:
                return False

        paddle_has_mark = self.has_vietnamese_mark(paddle_text)
        viet_has_mark = self.has_vietnamese_mark(viet_text)

        if self.looks_like_broken_vietnamese_text(paddle_text):
            if viet_has_mark:
                return True

            # Nếu Paddle đang chứa ký tự lỗi kiểu ?, Ö, Ę...
            # và VietOCR sạch hơn thì cũng cho phép thay
            bad_chars = ["?", "Ö", "ö", "Ę", "ę", "ą", "Ą", "å", "Å"]
            if any(ch in paddle_text for ch in bad_chars):
                if not any(ch in viet_text for ch in bad_chars):
                    return True

        if self.has_letters_and_digits(paddle_text):
            if not paddle_has_mark and viet_has_mark:
                return True

            if paddle_confidence < 0.75 and len(viet_text) >= len(paddle_text) * 0.65:
                return True
        
        # Paddle không dấu, VietOCR có dấu
        if not paddle_has_mark and viet_has_mark:
            return True

        # Paddle confidence thấp, VietOCR có vẻ hợp lý
        if paddle_confidence < 0.80 and len(viet_text) >= len(paddle_text) * 0.65:
            return True

        # Nếu Paddle đã có dấu và confidence cao thì giữ Paddle
        if paddle_has_mark and paddle_confidence >= 0.92:
            return False

        # Nếu cả hai đều không có dấu, giữ Paddle để tránh VietOCR sửa linh tinh
        if not paddle_has_mark and not viet_has_mark:
            return False

        return False

    # TODO Chạy OCR 1 lần với 1 ảnh preprocess
    def run_ocr_once(
        self,
        detect_image: np.ndarray,
        recognize_image: np.ndarray,
        mode: str
    ):
        """
        Thực hiện ocr
        """
        with self.lock:
            paddle_result = self.paddle_ocr.predict(detect_image)

        rows = self.parse_paddle_result(paddle_result)

        final_lines = []
        total_conf = 0.0
        vietocr_used_count = 0

        for row in rows:
            paddle_text = self.clean_text(row.get("text", ""))
            confidence = float(row.get("confidence", 0.0))
            bbox = row.get("bbox", [])

            if not paddle_text:
                continue

            final_text = paddle_text
            source = "paddle"
            viet_text = ""
            vietocr_tried = False
            if (
                self.use_vietocr
                and bbox
                and self.should_try_vietocr(paddle_text, confidence)
            ):
                vietocr_tried = True
                crop = self.crop_by_bbox(recognize_image, bbox)

                if crop is not None:
                    viet_text = self.recognize_with_vietocr(crop)

                    if self.should_use_vietocr_text(
                        paddle_text=paddle_text,
                        viet_text=viet_text,
                        paddle_confidence=confidence
                    ):
                        final_text = viet_text
                        source = "vietocr"
                        vietocr_used_count += 1

            final_lines.append({
                "index": len(final_lines),
                "text": final_text,
                "paddle_text": paddle_text,
                "confidence": confidence,
                "bbox": bbox,
                "source": source,
                "vietocr_tried":vietocr_tried
            })

            total_conf += confidence

        raw_text = "\n".join(line["text"] for line in final_lines)
        avg_confidence = total_conf / len(final_lines) if final_lines else 0.0

        return {
            "raw_text": raw_text,
            "lines": final_lines,
            "avg_confidence": avg_confidence,
            "mode": mode,
            "device": self.device,
            "vietocr": self.use_vietocr,
            "vietocr_used_count": vietocr_used_count
        }

    # TODO Hàm chính
    def extract(self, image_np: np.ndarray):
        """Hàm chính:
        1. Resize ảnh
        2. Thử ocr với chế độ sáng trước
        3. Thử sang medium"""
        original_img = self.resize_image(image_np, max_width=1600)

        # Chạy ở chế độ light trước
        light_img = self.preprocess_detect_light(original_img)
        light_result = self.run_ocr_once(
            detect_image=light_img,
            recognize_image=original_img,
            mode="light"
        )
        if (
            light_result["avg_confidence"] >= 0.84
            and len(light_result["lines"]) >= 4
        ):
            return light_result

        # Medium
        medium_img = self.preprocess_detect_medium(original_img)
        medium_result = self.run_ocr_once(
            detect_image=medium_img,
            recognize_image=original_img,
            mode="medium"
        )
        if len(medium_result["lines"]) > len(light_result["lines"]):
            return medium_result

        if medium_result["avg_confidence"] > light_result["avg_confidence"] + 0.03:
            return medium_result

        return light_result


ocr_engine = OCREngine()