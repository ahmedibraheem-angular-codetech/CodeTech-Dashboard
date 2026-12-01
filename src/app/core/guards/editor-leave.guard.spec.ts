import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { authSession } from '../auth/auth-session.fixture';
import { AuthService } from '../auth/auth.service';
import { createEditorLeaveGuard, type EditorLeaveCheck } from './editor-leave.guard';

describe('createEditorLeaveGuard', () => {
  const route = {} as ActivatedRouteSnapshot;
  const state = {} as RouterStateSnapshot;
  const guard = createEditorLeaveGuard<EditorLeaveCheck>();

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([])), provideHttpClientTesting()],
    });
    TestBed.inject(AuthService).session.set(
      authSession({ token: 't', email: 'admin@codetech.sa', name: 'Admin', profileLoaded: true }),
    );
  });

  function run(component: EditorLeaveCheck | null) {
    return TestBed.runInInjectionContext(() =>
      guard(component as EditorLeaveCheck, route, state, state),
    );
  }

  it('lets the user leave at once when the session expired from a 401', async () => {
    const canLeave = vi.fn().mockResolvedValue(false);
    TestBed.inject(AuthService).expireSession();

    expect(await run({ canLeave })).toBe(true);
    expect(canLeave).not.toHaveBeenCalled();
  });

  it('asks the editor when it is dirty and the session is healthy', async () => {
    const canLeave = vi.fn().mockResolvedValue(false);

    expect(await run({ canLeave })).toBe(false);
    expect(canLeave).toHaveBeenCalledTimes(1);
  });

  it('lets the user leave when the editor is clean', async () => {
    const canLeave = vi.fn().mockResolvedValue(true);

    expect(await run({ canLeave })).toBe(true);
    expect(canLeave).toHaveBeenCalledTimes(1);
  });

  it('allows the navigation when there is no component instance', async () => {
    expect(await run(null)).toBe(true);
  });
});
