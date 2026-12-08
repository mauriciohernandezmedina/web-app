/**
 * Copyright since 2025 Mifos Initiative
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

/** Angular Imports */
import { Injectable, inject } from '@angular/core';
import { HttpEvent, HttpInterceptor, HttpHandler, HttpRequest } from '@angular/common/http';

/** rxjs Imports */
import { Observable } from 'rxjs';

/** Environment Configuration */
import { SettingsService } from 'app/settings/settings.service';

/**
 * Http request interceptor to prefix a request with `serverUrl`.
 */
@Injectable()
export class ApiPrefixInterceptor implements HttpInterceptor {
  private settingsService = inject(SettingsService);

  /**
   * Intercepts a Http request and prefixes it with `serverUrl`.
   */
  intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {
    let baseUrl = this.settingsService.serverUrl;

    const versionRegex = /^\/(v[1-9][0-9]*\/).*$/;
    if (versionRegex.test(request.url)) {
      baseUrl = this.settingsService.baseServerUrl;
    }
    if (request.url.includes('/actuator/')) {
      baseUrl = this.settingsService.serverHost;
    }

    /**
     * Ignore URLs that are complete for i18n
     * **__NOTE__** OAuth2 endpoints are handled by angular-oauth2-oidc library
     */
    const isRelativeApiCall = !request.url.includes('http:') && !request.url.includes('https:');
    const nextUrl = isRelativeApiCall ? baseUrl + request.url : request.url;
    const isFineractCall = isRelativeApiCall || request.url.includes('/fineract-provider/');

    let nextParams = request.params;
    let nextBody = request.body;

    if (isFineractCall) {
      const paramLocale = nextParams.get('locale');
      if (paramLocale && this.isGenericSpanishLocale(paramLocale)) {
        nextParams = nextParams.set('locale', 'es_HN');
      }
      if (nextBody && this.isPlainObject(nextBody)) {
        nextBody = this.normalizeBodyLocale(nextBody);
      } else if (Array.isArray(nextBody)) {
        nextBody = nextBody.map((item) => (this.isPlainObject(item) ? this.normalizeBodyLocale(item) : item));
      }
    }

    if (nextUrl !== request.url || nextParams !== request.params || nextBody !== request.body) {
      request = request.clone({ url: nextUrl, params: nextParams, body: nextBody });
    }
    return next.handle(request);
  }

  private isGenericSpanishLocale(locale: string): boolean {
    const normalized = locale.trim().toLowerCase();
    return normalized === 'es' || normalized === 'es-mx' || normalized === 'es-hn';
  }

  private isPlainObject(value: unknown): value is Record<string, any> {
    if (value === null || typeof value !== 'object') {
      return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  }

  private normalizeBodyLocale(obj: Record<string, any>): Record<string, any> {
    let changed = false;
    const copy: Record<string, any> = { ...obj };
    if (typeof copy['locale'] === 'string' && this.isGenericSpanishLocale(copy['locale'])) {
      copy['locale'] = 'es_HN';
      changed = true;
    }
    if (Array.isArray(copy['datatables'])) {
      copy['datatables'] = copy['datatables'].map((dt: any) => {
        if (this.isPlainObject(dt) && this.isPlainObject(dt['data'])) {
          const normalizedData = this.normalizeBodyLocale(dt['data']);
          if (normalizedData !== dt['data']) {
            changed = true;
            return { ...dt, data: normalizedData };
          }
        }
        return dt;
      });
    }
    return changed ? copy : obj;
  }
}
