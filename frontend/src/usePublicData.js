import { useEffect, useState } from "react";

const loadingResult = { data: null, error: "", loading: true };

export function usePublicData(load, id) {
  const [result, setResult] = useState({ ...loadingResult, id });

  useEffect(() => {
    const controller = new AbortController();

    load({ id, signal: controller.signal }).then(
      (data) => {
        if (!controller.signal.aborted) {
          setResult({ data, error: "", loading: false, id });
        }
      },
      (error) => {
        if (!controller.signal.aborted) {
          setResult({ data: null, error: error.message, loading: false, id });
        }
      }
    );

    return () => controller.abort();
  }, [load, id]);

  return result.id === id ? result : loadingResult;
}

