'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { ApiError } from '@/lib/api';
import { parseErrorMessage } from '@/lib/utils';

interface UseApiOptions<T> {
  onSuccess?: (data: T) => void;
  onError?: (error: string) => void;
  initialData?: T;
}

interface UseApiResult<T, Args extends unknown[]> {
  data: T | undefined;
  isLoading: boolean;
  error: string | null;
  execute: (...args: Args) => Promise<T | undefined>;
  reset: () => void;
}

/**
 * Hook for making API calls with loading and error states
 */
export function useApi<T, Args extends unknown[] = []>(
  apiFunction: (...args: Args) => Promise<{ success: boolean; data?: T; error?: string }>,
  options: UseApiOptions<T> = {}
): UseApiResult<T, Args> {
  const { onSuccess, onError, initialData } = options;
  const [data, setData] = useState<T | undefined>(initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const execute = useCallback(
    async (...args: Args): Promise<T | undefined> => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await apiFunction(...args);
        if (response.success && response.data !== undefined) {
          setData(response.data);
          onSuccess?.(response.data);
          return response.data;
        } else {
          const errorMessage = response.error || 'Request failed';
          setError(errorMessage);
          onError?.(errorMessage);
          return undefined;
        }
      } catch (err) {
        const errorMessage = parseErrorMessage(err);
        setError(errorMessage);
        onError?.(errorMessage);
        return undefined;
      } finally {
        setIsLoading(false);
      }
    },
    [apiFunction, onSuccess, onError]
  );

  const reset = useCallback(() => {
    setData(initialData);
    setError(null);
    setIsLoading(false);
  }, [initialData]);

  return { data, isLoading, error, execute, reset };
}

/**
 * Hook for fetching data on mount with automatic refetching
 */
export function useFetch<T>(
  apiFunction: () => Promise<{ success: boolean; data?: T; error?: string }>,
  options: UseApiOptions<T> & {
    enabled?: boolean;
    refetchInterval?: number;
    deps?: unknown[];
  } = {}
) {
  const { enabled = true, refetchInterval, deps = [], ...apiOptions } = options;
  const { data, isLoading, error, execute, reset } = useApi(apiFunction, apiOptions);
  const intervalRef = useRef<NodeJS.Timeout>();

  const refetch = useCallback(() => {
    execute();
  }, [execute]);

  useEffect(() => {
    if (enabled) {
      execute();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);

  useEffect(() => {
    if (refetchInterval && enabled) {
      intervalRef.current = setInterval(execute, refetchInterval);
      return () => {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
        }
      };
    }
  }, [refetchInterval, enabled, execute]);

  return { data, isLoading, error, refetch, reset };
}

/**
 * Hook for mutations (POST, PATCH, DELETE)
 */
export function useMutation<T, Args extends unknown[] = []>(
  mutationFunction: (...args: Args) => Promise<{ success: boolean; data?: T; error?: string }>,
  options: UseApiOptions<T> = {}
) {
  const { data, isLoading, error, execute, reset } = useApi(mutationFunction, options);

  return {
    data,
    isLoading,
    isSubmitting: isLoading,
    error,
    mutate: execute,
    reset,
  };
}

/**
 * Hook for handling optimistic updates
 */
export function useOptimisticMutation<T, Args extends unknown[]>(
  mutationFunction: (...args: Args) => Promise<{ success: boolean; data?: T; error?: string }>,
  options: UseApiOptions<T> & {
    optimisticUpdate: (args: Args) => T;
    rollback: (previousData: T | undefined) => void;
  }
) {
  const { optimisticUpdate, rollback, ...apiOptions } = options;
  const [data, setData] = useState<T | undefined>(apiOptions.initialData);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previousDataRef = useRef<T | undefined>();

  const mutate = useCallback(
    async (...args: Args): Promise<T | undefined> => {
      previousDataRef.current = data;
      setIsLoading(true);
      setError(null);

      // Apply optimistic update
      const optimisticData = optimisticUpdate(args);
      setData(optimisticData);

      try {
        const response = await mutationFunction(...args);
        if (response.success && response.data !== undefined) {
          setData(response.data);
          apiOptions.onSuccess?.(response.data);
          return response.data;
        } else {
          // Rollback on failure
          rollback(previousDataRef.current);
          setData(previousDataRef.current);
          const errorMessage = response.error || 'Request failed';
          setError(errorMessage);
          apiOptions.onError?.(errorMessage);
          return undefined;
        }
      } catch (err) {
        // Rollback on error
        rollback(previousDataRef.current);
        setData(previousDataRef.current);
        const errorMessage = parseErrorMessage(err);
        setError(errorMessage);
        apiOptions.onError?.(errorMessage);
        return undefined;
      } finally {
        setIsLoading(false);
      }
    },
    [data, mutationFunction, optimisticUpdate, rollback, apiOptions]
  );

  return { data, isLoading, error, mutate };
}
