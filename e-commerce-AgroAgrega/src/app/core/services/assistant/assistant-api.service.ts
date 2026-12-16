import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import type { ApiSuccessResponse } from '../../models/api-response.model';

export interface AssistantChatReply {
    reply: string;
    productIds: string[];
}

@Injectable({ providedIn: 'root' })
export class AssistantApiService {
    private readonly http = inject(HttpClient);
    private readonly url = `${environment.apiUrl.replace(/\/+$/, '')}/assistant/chat`;

    chat(message: string): Observable<AssistantChatReply> {
        return this.http
            .post<ApiSuccessResponse<AssistantChatReply>>(this.url, { message })
            .pipe(
                timeout(30000),
                map((response) => response.data),
            );
    }
}