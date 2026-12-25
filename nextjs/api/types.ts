export interface ApiResponse<T> {
  data: T | null
  error: ApiError | null
}

export interface ApiError {
  message: string
  code?: string
  status?: number
  requestId?: string
  fieldErrors?: Record<string, string>
}
