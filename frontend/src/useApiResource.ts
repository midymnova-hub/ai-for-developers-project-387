import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react'
import { apiErrorMessage } from './errors'

type ApiResult<T> = {
  data?: T
  error?: unknown
}

type UseApiResourceOptions = {
  fallbackMessage: string
  enabled?: boolean
  clearDataOnLoad?: boolean
}

export type ApiResource<T> = {
  data: T | undefined
  loading: boolean
  error: string | null
  reload: () => void
  setData: Dispatch<SetStateAction<T | undefined>>
  clearError: () => void
}

export function useApiResource<T>(
  load: () => Promise<ApiResult<T>>,
  loadKey: string,
  options: UseApiResourceOptions,
): ApiResource<T> {
  const { fallbackMessage, enabled = true, clearDataOnLoad = false } = options
  const [data, setData] = useState<T | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)

  const loadRef = useRef(load)
  const fallbackRef = useRef(fallbackMessage)

  useEffect(() => {
    loadRef.current = load
    fallbackRef.current = fallbackMessage
  })

  useEffect(() => {
    if (!enabled) {
      return
    }
    let cancelled = false
    // oxlint-disable-next-line react/set-state-in-effect
    setLoading(true)
    setError(null)
    if (clearDataOnLoad) {
      setData(undefined)
    }

    void loadRef.current().then(({ data: nextData, error: nextError }) => {
      if (cancelled) {
        return
      }
      if (nextError !== undefined || nextData === undefined) {
        setError(apiErrorMessage(nextError, fallbackRef.current))
      } else {
        setData(nextData)
      }
      setLoading(false)
    })

    return () => {
      cancelled = true
    }
  }, [clearDataOnLoad, enabled, loadKey, reloadCount])

  const reload = useCallback(() => {
    setReloadCount((count) => count + 1)
  }, [])
  const clearError = useCallback(() => {
    setError(null)
  }, [])

  return {
    data,
    loading: enabled && loading,
    error,
    reload,
    setData,
    clearError,
  }
}
