import { dispatchApiRequest } from "../firebase/apiBridge";

function wrapMethod(method) {
  return async (url, dataOrConfig = null) => {
    const payload = method === "GET" || method === "DELETE" ? null : dataOrConfig;
    const data = await dispatchApiRequest(method, url, payload);
    return { data, status: method === "POST" ? 201 : 200 };
  };
}

export const http = {
  get: wrapMethod("GET"),
  post: wrapMethod("POST"),
  put: wrapMethod("PUT"),
  patch: wrapMethod("PATCH"),
  delete: wrapMethod("DELETE"),
};
