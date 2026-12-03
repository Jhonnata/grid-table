import {inject, Injectable} from '@angular/core';
import {Observable, throwError} from 'rxjs';
import {HttpClient, HttpErrorResponse} from '@angular/common/http';
import {catchError} from 'rxjs/operators';
import {environment} from '../../environment';
import {User} from '../models/user';
import {normalizeApiError} from '../utilities/api-error';

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  private http = inject(HttpClient);

  auth(user: User): Observable<any> {
    return this.http.post<any>(`${environment.apiUrl}/auth/login`, user);
  }

  list(endpoint: string, filter?: any): Observable<any> {
    return this.http.get<any>(`${environment.apiUrl}/${endpoint}`, {params: filter}).pipe(
      catchError(this.handleError)
    );
  }

  patch(endpoint: string, body: any): Observable<any> {
    return this.http.patch<any>(`${environment.apiUrl}/${endpoint}`, body, {
      headers: { 'Content-Type': 'application/json-patch+json' }
    }).pipe(
      catchError(this.handleError)
    );
  }

  put(endpoint: string, body: any): Observable<any> {
    return this.http.put<any>(`${environment.apiUrl}/${endpoint}`, body).pipe(
      catchError(this.handleError)
    );
  }

  post(endpoint: string, body: any, filter?: any): Observable<any> {
    return this.http.post<any>(`${environment.apiUrl}/${endpoint}`, body, {params: filter}).pipe(
      catchError(this.handleError)
    );
  }

  // Manipulação de erros
  handleError(error: HttpErrorResponse): any {
    return throwError(() => normalizeApiError(error));
  }


}

