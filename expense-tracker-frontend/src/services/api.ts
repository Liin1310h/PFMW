import { getT } from "../utils/i18n";
import { translateServerText } from "../utils/serverText";
import axios from "axios";
import { API_ORIGIN } from "../config/api";
import { emitAccountLocked } from "../events/authEvents";

const API = axios.create({
  baseURL: `${API_ORIGIN}/api`,
});

// tự động gắn token vào header
API.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

let isHandlingAccountLocked = false;

// Xử lý lỗi xác thực | tài khoản bị khoá
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const data = error.response?.data;
    if (typeof data === "string") {
      error.response.data = translateServerText(data);
    } else if (typeof data?.message === "string") {
      data.message = translateServerText(data.message);
    }

    const status = error.response?.status;
    const code = error.response?.data?.code;
    const message =
      error.response?.data?.message ||
      getT().common.somethingWentWrongPleaseContactAn;

    // Trường hợp tài khoản bị khoá
    if (status === 403 && code === "ACCOUNT_LOCKED") {
      if (!isHandlingAccountLocked) {
        isHandlingAccountLocked = true;

        localStorage.removeItem("token");
        localStorage.removeItem("user");

        sessionStorage.setItem("account_locked_message", message);

        emitAccountLocked(message);
      }

      return Promise.reject(error);
    }

    if (status === 401) {
      localStorage.removeItem("token");
      localStorage.removeItem("user");

      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  },
);
export default API;
