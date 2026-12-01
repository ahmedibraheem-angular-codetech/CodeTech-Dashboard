import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { apiUrl } from '../config/api';
import { API_LATENCY_MS } from '../config/latency';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { authSession } from './auth-session.fixture';
import type { LoginPayload, ProfileUserDto } from './auth.model';
import { AuthService } from './auth.service';

@Component({ template: '' })
class LoginStub {}

const BASE = environment.apiUrl;
const LOGIN = apiUrl(BASE, 'admin/auth/login');
const LOGOUT = apiUrl(BASE, 'admin/auth/logout');
const FORGOT = apiUrl(BASE, 'admin/auth/forgot-password');
const VERIFY_CODE = apiUrl(BASE, 'admin/auth/verify-code');
const PROFILE = apiUrl(BASE, 'admin/profile');
const SOME_API = apiUrl(BASE, 'admin/products');

const LOGIN_BODY: { data: LoginPayload } = {
  data: {
    token: 'api-token',
    user: {
      id: 7,
      code: 'USE-00007',
      name: 'Admin',
      username: null,
      email: 'admin@codetech-sa.com',
      phone: null,
      status: 'active',
      role: { id: 1, name: 'Admin', is_protected: true },
      avatar_url: null,
    },
  },
};

const PROFILE_BODY: { data: ProfileUserDto } = {
  data: {
    id: 7,
    code: 'USE-00007',
    name: 'Admin',
    username: null,
    email: 'admin@codetech-sa.com',
    phone: null,
    status: 'active',
    role: { id: 1, name: 'Admin', is_protected: true },
    avatar: null,
    blocked_reason: null,
    blocked_at: null,
    last_login_at: null,
    last_activity_at: null,
    created_at: '2026-10-20T08:00:00.000000Z',
    updated_at: '2026-10-29T09:30:00.000000Z',
    birth_date: null,
    about: null,
    permissions: ['products.view'],
  },
};

describe('AuthService.sessionExpired', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', component: LoginStub }]),
        { provide: API_LATENCY_MS, useValue: 0 },
      ],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function signIn() {
    auth.session.set(
      authSession({ token: 't', email: 'admin@codetech.sa', name: 'Admin', profileLoaded: true }),
    );
  }

  async function request(status: number) {
    const call = firstValueFrom(TestBed.inject(HttpClient).get(SOME_API)).catch(
      (error: unknown) => error,
    );
    http.expectOne(SOME_API).flush('x', { status, statusText: 'x' });
    await call;
    await TestBed.inject(Router).navigateByUrl(TestBed.inject(Router).url);
  }

  it('starts false', () => {
    expect(auth.sessionExpired()).toBe(false);
  });

  it('turns true when an API 401 clears a live session', async () => {
    signIn();

    await request(401);

    expect(auth.session()).toBeNull();
    expect(auth.sessionExpired()).toBe(true);
  });

  it('stays false when no session existed to expire', () => {
    expect(auth.expireSession()).toBe(false);
    expect(auth.sessionExpired()).toBe(false);
  });

  it('stays false for other API failures', async () => {
    signIn();

    await request(500);

    expect(auth.session()).not.toBeNull();
    expect(auth.sessionExpired()).toBe(false);
  });

  it('stays false on an ordinary logout', () => {
    signIn();

    auth.logout();
    http.expectOne(LOGOUT).flush('', { status: 204, statusText: 'No Content' });

    expect(auth.session()).toBeNull();
    expect(auth.sessionExpired()).toBe(false);
  });

  it('resets on the next sign-in', async () => {
    signIn();
    await request(401);
    expect(auth.sessionExpired()).toBe(true);

    const login = firstValueFrom(auth.login('admin@codetech-sa.com', 'Password@123', false));
    http.expectOne(LOGIN).flush(LOGIN_BODY);
    http.expectOne(FORGOT).flush({ message: 'ok' });
    await login;
    expect(auth.sessionExpired()).toBe(true);

    const verify = firstValueFrom(auth.verify('0427'));
    http.expectOne(VERIFY_CODE).flush({ message: 'ok' });
    http.expectOne(PROFILE).flush(PROFILE_BODY);
    await verify;

    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.sessionExpired()).toBe(false);
  });
});
