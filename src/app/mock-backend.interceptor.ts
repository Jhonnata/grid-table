import {HttpInterceptorFn, HttpResponse} from '@angular/common/http';
import {of} from 'rxjs';
import {delay} from 'rxjs/operators';
import {IStatus} from '../../../grid-table/src/index';

export interface DemoPerson {
  id: string;
  name: string;
  role: string;
  email: string;
}

export interface DemoSelectOption {
  id: string;
  text: string;
  Codigo?: string;
  Nome?: string;
}

export const DEMO_MODALIDADES: DemoSelectOption[] = [
  {id: 'Presencial', text: 'Presencial', Codigo: 'Presencial', Nome: 'Presencial'},
  {id: 'Hibrido', text: 'Híbrido', Codigo: 'Hibrido', Nome: 'Híbrido'},
  {id: 'Digital-EAD', text: 'Digital (EAD)', Codigo: 'Digital-EAD', Nome: 'Digital (EAD)'},
  {id: 'Semipresencial', text: 'Semipresencial', Codigo: 'Semipresencial', Nome: 'Semipresencial'},
];

export const DEMO_CAMPI: DemoSelectOption[] = [
  {id: 'Chácara Santo Antônio', text: 'Chácara Santo Antônio'},
  {id: 'Paraíso', text: 'Paraíso'},
  {id: 'Alphaville', text: 'Alphaville'},
  {id: 'Paulista', text: 'Paulista'},
  {id: 'Tatuapé', text: 'Tatuapé'},
  {id: ' Marquês', text: 'Marquês de São Vicente'},
];

export const DEMO_TURNOS: DemoSelectOption[] = [
  {id: 'Matutino', text: 'Matutino', Codigo: 'Matutino', Nome: 'Matutino'},
  {id: 'Vespertino', text: 'Vespertino', Codigo: 'Vespertino', Nome: 'Vespertino'},
  {id: 'Noturno', text: 'Noturno', Codigo: 'Noturno', Nome: 'Noturno'},
  {id: 'Integral', text: 'Integral', Codigo: 'Integral', Nome: 'Integral'},
];

export const DEMO_USERS: DemoPerson[] = [
  {id: 'Ana Souza', name: 'Ana Souza', role: 'Coordenadora Acadêmica', email: 'ana.souza@unip.br'},
  {id: 'Bruno Lima', name: 'Bruno Lima', role: 'Coordenador de Curso', email: 'bruno.lima@unip.br'},
  {id: 'Carla Dias', name: 'Carla Dias', role: 'Facilitadora Pedagógica', email: 'carla.dias@unip.br'},
  {id: 'Daniel Rocha', name: 'Daniel Rocha', role: 'Líder de Turma', email: 'daniel.rocha@unip.br'},
  {id: 'Eduarda Alves', name: 'Eduarda Alves', role: 'Supervisora de Campus', email: 'eduarda.alves@unip.br'},
  {id: 'Fernando Costa', name: 'Fernando Costa', role: 'Docente Titular', email: 'fernando.costa@unip.br'},
];

export const DEMO_COURSE_STATUS: IStatus = {
  id: 'course-status',
  guid: 'e901a576-a081-45e8-949b-319aacad939e',
  name: 'Situação do Curso',
  status: [
    {
      guid: 'st-ativo',
      text: 'Ativo',
      value: 'ATIVO',
      style: 'background-color: rgb(0, 200, 117);',
    },
    {
      guid: 'st-revisao',
      text: 'Em revisão',
      value: 'EM_REVISAO',
      style: 'background-color: rgb(253, 171, 61);',
    },
    {
      guid: 'st-suspenso',
      text: 'Suspenso',
      value: 'SUSPENSO',
      style: 'background-color: rgb(235, 51, 72);',
    },
    {
      guid: 'st-planejado',
      text: 'Planejado',
      value: 'PLANEJADO',
      style: 'background-color: rgb(87, 155, 252);',
    },
    {
      guid: 'st-aguardando',
      text: 'Aguardando MEC',
      value: 'AGUARDANDO',
      style: 'background-color: rgb(146, 53, 204);',
    },
  ],
};

export const DEMO_CLASS_STATUS: IStatus = {
  id: 'class-status',
  guid: '04bf6581-9356-459a-9d6e-816bb8026997',
  name: 'Situação da Turma',
  status: [
    {
      guid: 'turma-ativa',
      text: 'Ativa',
      value: 'ATIVA',
      style: 'background-color: rgb(0, 200, 117);',
    },
    {
      guid: 'turma-revisao',
      text: 'Em revisão',
      value: 'EM_REVISAO',
      style: 'background-color: rgb(253, 171, 61);',
    },
    {
      guid: 'turma-confirmada',
      text: 'Confirmada',
      value: 'CONFIRMADA',
      style: 'background-color: rgb(0, 169, 199);',
    },
    {
      guid: 'turma-cancelada',
      text: 'Cancelada',
      value: 'CANCELADA',
      style: 'background-color: rgb(235, 51, 72);',
    },
  ],
};

const statusStore = new Map<string, IStatus>([
  ['e901a576-a081-45e8-949b-319aacad939e', structuredClone(DEMO_COURSE_STATUS)],
  ['04bf6581-9356-459a-9d6e-816bb8026997', structuredClone(DEMO_CLASS_STATUS)],
]);

export const mockBackendInterceptor: HttpInterceptorFn = (req, next) => {
  const url = req.url;
  if (new URL(url, location.origin).pathname.startsWith('/pricing/')) return next(req);

  // Comment/history examples always use the real API, including grids with local rows.
  if (/\/(gridComments|gridActivities)(\/|$)/.test(new URL(url, location.origin).pathname)) return next(req);

  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('api') === 'json-server'
    && /^\/(courses|classes|users|modalities|shifts|statusLists|gridDefinitions|gridPreferences|gridBootstrap)(\/|$)/.test(new URL(url, location.origin).pathname)) {
    return next(req);
  }

  if (!url.includes('localhost:3000') && !url.startsWith('/api/')) {
    return next(req);
  }

  // GET / PATCH de catálogos de status
  if (url.includes('/status/')) {
    const isClassStatus = url.includes('04bf6581-9356-459a-9d6e-816bb8026997');
    const key = isClassStatus
      ? '04bf6581-9356-459a-9d6e-816bb8026997'
      : 'e901a576-a081-45e8-949b-319aacad939e';
    const current = statusStore.get(key) ?? DEMO_COURSE_STATUS;

    if (req.method === 'PATCH' || req.method === 'PUT') {
      const body = (req.body ?? {}) as Partial<IStatus>;
      const updated: IStatus = {
        ...current,
        name: body.name ?? current.name,
        status: Array.isArray(body.status) ? body.status : current.status,
      };
      statusStore.set(key, updated);
      return of(new HttpResponse({status: 200, body: updated})).pipe(delay(120));
    }

    return of(new HttpResponse({status: 200, body: current})).pipe(delay(80));
  }

  // GET de pessoas/coordenadores
  if (url.includes('/users') || url.includes('/owners') || url.includes('/person')) {
    return of(new HttpResponse({status: 200, body: DEMO_USERS})).pipe(delay(80));
  }

  // GET de modalidades
  if (url.includes('/modalidades')) {
    return of(new HttpResponse({status: 200, body: DEMO_MODALIDADES})).pipe(delay(80));
  }

  // GET de campi
  if (url.includes('/campi')) {
    return of(new HttpResponse({status: 200, body: DEMO_CAMPI})).pipe(delay(80));
  }

  // GET de turnos / durações
  if (url.includes('/turnos') || url.includes('/duracoes')) {
    return of(new HttpResponse({status: 200, body: DEMO_TURNOS})).pipe(delay(80));
  }

  // Persistência simulada (PATCH / PUT / POST de células e linhas)
  if (req.method === 'PATCH' || req.method === 'PUT' || req.method === 'POST') {
    return of(
      new HttpResponse({
        status: 200,
        body: {
          ok: true,
          method: req.method,
          url: req.urlWithParams,
          payload: req.body,
          savedAt: new Date().toISOString(),
        },
      }),
    ).pipe(delay(220));
  }

  return of(new HttpResponse({status: 200, body: []})).pipe(delay(80));
};
