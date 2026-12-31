import {
  applyDecorators,
  Body,
  CanActivate,
  Catch,
  Controller,
  createParamDecorator,
  DynamicModule,
  ExecutionContext,
  ExceptionFilter,
  ArgumentsHost,
  Get,
  HttpCode,
  Inject,
  Injectable,
  Module,
  Param,
  Post,
  Query,
  SetMetadata,
  UseFilters,
  UseGuards,
} from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  type SchemaObject,
} from '@nestjs/swagger'
import {
  apiSchema,
  archiveInput,
  draftInput,
  processKey,
  FlowError,
  decisionInput,
  publishInput,
  runId,
  submissionInput,
  type Permission,
  type Principal,
  type Store,
} from '@flowminate/core'

type Request = { headers: Record<string, string | undefined>; actor?: Principal }
export interface FlowConfig {
  store: Store
  authenticate(request: Request): Principal | null | Promise<Principal | null>
  defaultLocale?: 'fa' | 'en'
}
const CONFIG = Symbol('flowminate')
const ACL = Symbol('permission')
const messages = {
  unauthorized: [401, 'ورود به سامانه لازم است.', 'Sign in to continue.'],
  forbidden: [403, 'اجازهٔ این عملیات را ندارید.', 'Permission denied.'],
  invalid: [400, 'ساختار درخواست معتبر نیست.', 'Invalid request.'],
  graph: [400, 'اتصال مراحل گردش‌کار را بررسی کنید.', 'Check the workflow connections.'],
  amount: [
    400,
    'مبلغ مثبت را با حداکثر دو رقم اعشار وارد کنید.',
    'Provide a positive amount with at most two decimal places.',
  ],
  fields: [400, 'فیلدهای فرم را بررسی کنید.', 'Check the form fields.'],
  conflict: [
    409,
    'وضعیت یا نسخه تغییر کرده است. اطلاعات را تازه کنید.',
    'The version or task has changed. Refresh and try again.',
  ],
  missing: [404, 'درخواست پیدا نشد.', 'Request not found.'],
  internal: [500, 'عملیات انجام نشد.', 'Operation failed.'],
} as const

function locale(header: string | undefined, fallback: 'fa' | 'en') {
  const candidates = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', weight = 'q=1'] = part
        .trim()
        .toLowerCase()
        .split(/\s*;\s*/)
      return { key: tag.split('-')[0], q: Number(weight.slice(2)) }
    })
    .filter((c) => c.q > 0 && c.q <= 1)
    .sort((a, b) => b.q - a.q)
  for (const { key } of candidates) if (key === 'fa' || key === 'en') return key
  return fallback
}

@Catch()
class ErrorFilter implements ExceptionFilter {
  constructor(@Inject(CONFIG) private config: FlowConfig) {}
  catch(error: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp()
    const lang = locale(
      ctx.getRequest<Request>().headers['accept-language'],
      this.config.defaultLocale ?? 'en',
    )
    const code = error instanceof FlowError ? error.code : 'internal'
    const [status, fa, en] = messages[code]
    const res = ctx.getResponse()
    res.setHeader('Content-Language', lang)
    res.setHeader('Vary', 'Accept-Language')
    res.status(status).json({
      code,
      message: lang === 'fa' ? fa : en,
      fieldId: error instanceof FlowError ? error.fieldId : undefined,
    })
  }
}

@Injectable()
class Access implements CanActivate {
  constructor(
    @Inject(CONFIG) private config: FlowConfig,
    private reflector: Reflector,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    const http = ctx.switchToHttp()
    http.getResponse().setHeader('Cache-Control', 'private, no-store')
    const request = http.getRequest<Request>()
    const actor = await this.config.authenticate(request)
    if (!actor?.tenant.trim() || !actor.user.trim()) throw new FlowError('unauthorized')
    const permission = this.reflector.get<Permission | undefined>(ACL, ctx.getHandler())
    if (!permission || !actor.permissions.includes(permission)) throw new FlowError('forbidden')
    request.actor = actor
    return true
  }
}
const Actor = createParamDecorator(
  (_, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<Request>().actor,
)
function route(
  permission: Permission,
  summary: string,
  response: 'version' | 'workItems' | 'run' | 'archived' | 'catalog' | 'draftSaved',
  input?: 'publish' | 'submit' | 'review' | 'archive' | 'draftInput',
) {
  return applyDecorators(
    SetMetadata(ACL, permission),
    ApiOperation({ summary }),
    HttpCode(200),
    ApiResponse({ status: 200, schema: apiSchema(response) as SchemaObject }),
    ...[400, 401, 403, 404, 409, 500].map((status) =>
      ApiResponse({ status, schema: apiSchema('error') as SchemaObject }),
    ),
    ...(input ? [ApiBody({ schema: apiSchema(input) as SchemaObject })] : []),
  )
}
function parse<T>(
  schema: { safeParse(value: unknown): { success: true; data: T } | { success: false } },
  value: unknown,
) {
  const result = schema.safeParse(value)
  if (!result.success) throw new FlowError('invalid')
  return result.data
}

@ApiTags('Flowminate')
@ApiBearerAuth()
@Controller('flows')
@UseGuards(Access)
@UseFilters(ErrorFilter)
class FlowController {
  constructor(@Inject(CONFIG) private config: FlowConfig) {}
  @Post('draft')
  @route('publish', 'Save a private workflow draft', 'draftSaved', 'draftInput')
  saveDraft(@Actor() actor: Principal, @Body() body: unknown) {
    if (!this.config.store.saveDraft) throw new FlowError('invalid')
    return this.config.store.saveDraft(actor, parse(draftInput, body))
  }
  @Get('active')
  @ApiQuery({ name: 'includeDraft', required: false, type: Boolean })
  @ApiQuery({ name: 'processId', required: false, type: String })
  @route('read', 'Get the latest published workflow', 'version')
  async active(
    @Actor() actor: Principal,
    @Query('processId') key?: string,
    @Query('includeDraft') include?: string,
  ) {
    const current = await this.config.store.active(
      actor,
      parse(processKey, key ?? 'main'),
      include === 'true',
    )
    if (!current) throw new FlowError('missing')
    return current
  }
  @Get('catalog')
  @route('read', 'List workflows for this organization', 'catalog')
  catalog(@Actor() actor: Principal) {
    return this.config.store.catalog(actor)
  }

  @Post('archive')
  @route('publish', 'Archive or restore a process', 'archived', 'archive')
  archive(@Actor() actor: Principal, @Body() body: unknown) {
    const { processId, archived, expected } = parse(archiveInput, body)
    return this.config.store.archive(actor, processId, archived, expected)
  }

  @Post('publish')
  @route('publish', 'Publish a workflow revision', 'version', 'publish')
  publish(@Actor() actor: Principal, @Body() body: unknown) {
    const { flow, expected, processId, draftRevision } = parse(publishInput, body)
    return this.config.store.publish(actor, expected, flow, processId, draftRevision)
  }

  @Post('runs')
  @route('submit', 'Start a published workflow', 'run', 'submit')
  submit(@Actor() actor: Principal, @Body() body: unknown) {
    const { version, requestId, answers, processId } = parse(submissionInput, body)
    return this.config.store.submit(actor, version, requestId, answers, processId)
  }

  @Post('runs/:id/review')
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @route('review', 'Complete a pending approval or task', 'run', 'review')
  review(@Actor() actor: Principal, @Param('id') id: string, @Body() body: unknown) {
    const { stepId, decision, answers } = parse(decisionInput, body)
    return this.config.store.review(actor, parse(runId, id), stepId, decision, answers)
  }

  @Get('runs')
  @route('read', 'List the 100 most recent runs for the current organization', 'workItems')
  list(@Actor() actor: Principal) {
    return this.config.store.list(actor)
  }
}

@Module({})
export class FlowModule {
  static register(config: FlowConfig): DynamicModule {
    return {
      module: FlowModule,
      controllers: [FlowController],
      providers: [{ provide: CONFIG, useValue: config }, Access, ErrorFilter],
    }
  }
}
