/** 和风接口失败。HTTP 错误走 problem+json，成功体里的 code 不是 200 时同样抛出。 */
export class QWeatherError extends Error {
  readonly httpStatus: number
  readonly title: string
  readonly detail: string
  readonly type?: string
  readonly invalidParams: string[]
  /** 响应体里的业务 code；HTTP 错误时通常没有 */
  readonly code?: string

  constructor(info: {
    httpStatus: number
    title: string
    detail?: string
    type?: string
    invalidParams?: string[]
    code?: string
  }) {
    super(info.detail || info.title)
    this.name = 'QWeatherError'
    this.httpStatus = info.httpStatus
    this.title = info.title
    this.detail = info.detail || info.title
    this.type = info.type
    this.invalidParams = info.invalidParams ?? []
    this.code = info.code
  }
}

interface ProblemBody {
  error?: {
    status?: number
    type?: string
    title?: string
    detail?: string
    invalidParams?: string[]
  }
  code?: string
}

export async function errorFromResponse(response: Response): Promise<QWeatherError> {
  const text = await response.text()
  let body: ProblemBody | null = null
  if (text) {
    try {
      body = JSON.parse(text) as ProblemBody
    } catch {
      body = null
    }
  }
  const problem = body?.error
  return new QWeatherError({
    httpStatus: problem?.status ?? response.status,
    title: problem?.title || response.statusText || '和风天气请求失败',
    detail: problem?.detail,
    type: problem?.type,
    invalidParams: problem?.invalidParams,
    code: body?.code,
  })
}
