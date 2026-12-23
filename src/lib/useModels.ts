import { useQuery } from '@tanstack/react-query'
import { loadModels, type ModelCfg } from './engine'

export function useModels() {
  const q = useQuery({ queryKey: ['models'], queryFn: loadModels, staleTime: Infinity })
  const models = q.data ?? []
  const byId = new Map<string, ModelCfg>(models.map((m) => [m.id, m]))
  return { models, byId, loading: q.isLoading, error: q.error }
}
