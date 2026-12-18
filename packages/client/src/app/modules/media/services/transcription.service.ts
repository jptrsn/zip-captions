import { HttpClient } from '@angular/common/http';
import { Inject, Injectable } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, from, Observable, tap } from 'rxjs';
import { Transcript, TranscriptTextSegment } from 'shared-ui';
import { LocalDbService } from '../../../services/local-db/local-db.service';

@Injectable({
  providedIn: 'root'
})
export class TranscriptionService {

  private transcriptId?: number;
  private lastTimestamp?: Date;
  private key: string;
  private dbInitialized: boolean;
  private initPromise?: Promise<void>;
  private createTranscriptPromise?: Promise<number>;
  private initGeneration = 0;
  private userEndpoint: string;

  constructor(@Inject(LocalDbService) private localDb: LocalDbService,
              @Inject(HttpClient) private http: HttpClient,
              @Inject(TranslateService) private translate: TranslateService) {

    const baseUrl = process.env['ZIP_AUTH_API_URL'] || 'http://localhost:3000'
    const apiVersion = process.env['ZIP_AUTH_API_VERSION'] || 'v1';
    const userRoute = process.env['ZIP_USER_API_ROUTE'] || 'user';
    this.userEndpoint = `${baseUrl}/${apiVersion}/${userRoute}`;
    this.dbInitialized = false;
    const key = localStorage.getItem('zip_captions_transcription');
    if (key) {
      this.key = key;
    } else {
      const array = new Uint8Array(32);
      self.crypto.getRandomValues(array);
      this.key = this._bytesToSring(array);
      localStorage.setItem('zip_captions_transcription', this.key);
    }
  }

  async initTranscriptDatabase(userId: string): Promise<void> {
    const generation = ++this.initGeneration;
    this.dbInitialized = false;
    const promise = (async () => {
      const resp = await firstValueFrom(this.http.post<{token: string}>(`${this.userEndpoint}/dbToken`, { key: this.key}));
      if (generation !== this.initGeneration) {
        return;
      }
      const encoded = this._stringToBytes(resp.token);
      await this.localDb.init(userId, encoded);
      if (generation !== this.initGeneration) {
        await this.localDb.deInitDatabase();
        return;
      }
      this.dbInitialized = true;
    })();
    this.initPromise = promise;
    try {
      await promise;
    } finally {
      if (this.initPromise === promise) {
        this.initPromise = undefined;
      }
    }
  }

  async deInitTranscriptDatabase(): Promise<void> {
    this.initGeneration++;
    this.initPromise = undefined;
    this.createTranscriptPromise = undefined;
    this.transcriptId = undefined;
    this.lastTimestamp = undefined;
    this.dbInitialized = false;
    await this.localDb.deInitDatabase();
  }

  dbIsInitialized(): boolean {
    return !!this.dbInitialized;
  }

  createTranscript(title?: string): Promise<number> {
    const promise = (async () => {
      if (this.initPromise) {
        await this.initPromise;
      }
      if (!this.dbInitialized) {
        throw new Error('Transcript database is not initialized');
      }
      const transcriptTitle = title ? title : await firstValueFrom(this.translate.get('TRANSCRIPT.blankTitle'));
      this.transcriptId = await this.localDb.createTranscript(transcriptTitle);
      this.lastTimestamp = new Date();
      return this.transcriptId;
    })();
    this.createTranscriptPromise = promise;
    return promise.finally(() => {
      if (this.createTranscriptPromise === promise) {
        this.createTranscriptPromise = undefined;
      }
    });
  }

  async createTranscriptSegment(text: string, start: Date | undefined): Promise<number> {
    if (this.createTranscriptPromise) {
      await this.createTranscriptPromise.catch(() => undefined);
    }
    if (this.initPromise) {
      await this.initPromise;
    }
    if (!this.dbInitialized) {
      throw new Error('Transcript database is not initialized');
    }
    if (this.transcriptId === undefined) {
      throw new Error('No transcript ID set');
    }
    if (!this.lastTimestamp) {
      throw new Error('No start timestamp defined');
    }
    const result = await this.localDb.createTranscriptSegment({
      transcriptId: this.transcriptId,
      text,
      start: start || this.lastTimestamp,
      end: new Date()
    });
    this.lastTimestamp = new Date();
    return result;
  }

  finalizeTranscript(): Observable<number> {
    if (!this.transcriptId) {
      throw new Error('No transcript ID set')
    }
    return from(this.localDb.updateTranscript(this.transcriptId, { end: new Date() })).pipe(
      tap(() => {
        this.transcriptId = undefined;
        this.lastTimestamp = undefined;
      })
    )
  }

  listTranscripts(): Observable<Transcript[]> {
    return from(this.localDb.listTranscripts());
  }

  listTranscriptSegments(transcriptId: number): Observable<TranscriptTextSegment[]> {
    return from(this.localDb.getTranscriptSegments(transcriptId));
  }

  getTranscriptById(transcriptId: number): Observable<Transcript | undefined> {
    return from(this.localDb.getTranscriptById(transcriptId));
  }

  updateTranscript(transcriptId: number, update: Partial<Transcript>) {
    return this.localDb.updateTranscript(transcriptId, update)
  }

  updateTranscriptSegment(segmentId: number, update: Partial<TranscriptTextSegment>) {
    return this.localDb.updateTranscriptSegment(segmentId, update);
  }

  deleteTranscript(transcriptId: number): Promise<void> {
    return this.localDb.deleteTranscript(transcriptId);
  }

  deleteDatabase(userId?: string): Observable<void> {
    this.initGeneration++;
    this.initPromise = undefined;
    this.createTranscriptPromise = undefined;
    this.transcriptId = undefined;
    this.lastTimestamp = undefined;
    this.dbInitialized = false;
    return from(this.localDb.deleteDatabase(userId))
  }

  // https://codereview.stackexchange.com/a/3589/75693
  private _bytesToSring(bytes: Uint8Array): string {
    const chars = [];
    for(let i = 0, n = bytes.length; i < n;) {
        chars.push(((bytes[i++] & 0xff) << 8) | (bytes[i++] & 0xff));
    }
    return String.fromCharCode.apply(null, chars);
  }

  // https://codereview.stackexchange.com/a/3589/75693
  private _stringToBytes(str: string): Uint8Array {
    const bytes = [];
    for(let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        bytes.push(char >>> 8, char & 0xFF);
    }
    return new Uint8Array(bytes.slice(0, 32));
  }
}
