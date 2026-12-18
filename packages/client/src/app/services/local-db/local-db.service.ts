import { Injectable } from '@angular/core';
import Dexie, { Observable, liveQuery } from 'dexie';
import { NON_INDEXED_FIELDS, applyEncryptionMiddleware } from 'dexie-encrypted';
import { of } from 'rxjs';
import { Transcript, TranscriptTextSegment, TranscriptTextSegmentUpdate } from 'shared-ui';
import { LocalDb } from './db';

const DB_NOT_INITIALIZED = 'Transcript database is not initialized';

@Injectable({
  providedIn: 'root'
})
export class LocalDbService {

  private db: LocalDb | null = null;
  private userIdHash = '';

  public async init(userId: string, symmetricKey: Uint8Array) {
    this.db?.close();
    this.userIdHash = await this._getUserHash(userId);
    const nextDb = new LocalDb(userId);
    applyEncryptionMiddleware(nextDb, symmetricKey, {
      transcripts: NON_INDEXED_FIELDS,
      transcriptSegments: NON_INDEXED_FIELDS
    }, async () => {
        console.log('dexie encrypt onkeychange')
      }
    );
    this.db = nextDb;
  }

  public async deInitDatabase() {
    this.db?.close();
    this.userIdHash = '';
    this.db = null;
  }

  listTranscripts(): Observable<Transcript[]> {
    const db = this.db;
    if (!db) {
      return of([]) as unknown as Observable<Transcript[]>;
    }
    return liveQuery(() => db.transcripts.where({ userIdHash: this.userIdHash }).toArray())
  }

  getTranscriptSegments(transcriptId: number): Observable<TranscriptTextSegment[]> {
    const db = this.db;
    if (!db) {
      return of([]) as unknown as Observable<TranscriptTextSegment[]>;
    }
    return liveQuery(() => db.transcriptSegments.where({ userIdHash: this.userIdHash, transcriptId }).sortBy('start'))
  }

  getTranscriptById(transcriptId: number): Observable<Transcript | undefined> {
    const db = this.db;
    if (!db) {
      return of(undefined) as unknown as Observable<Transcript | undefined>;
    }
    return liveQuery(() => db.transcripts.where({ userIdHash: this.userIdHash, id: transcriptId }).first())
  }

  updateTranscript(transcriptId: number, update: Partial<Transcript>): Promise<number> {
    if (!this.db) {
      return Promise.reject(new Error(DB_NOT_INITIALIZED));
    }
    return this.db.transcripts.update({id: transcriptId, userIdHash: this.userIdHash}, update)
  }

  createTranscript(title: string): Promise<number> {
    if (!this.db) {
      return Promise.reject(new Error(DB_NOT_INITIALIZED));
    }
    return this.db.transcripts.add({ title, userIdHash: this.userIdHash, start: new Date() })
  }

  createTranscriptSegment(segment: TranscriptTextSegmentUpdate): Promise<number> {
    if (!this.db) {
      return Promise.reject(new Error(DB_NOT_INITIALIZED));
    }
    return this.db.transcriptSegments.add({...segment, userIdHash: this.userIdHash });
  }

  updateTranscriptSegment(segmentId: number, update: Partial<TranscriptTextSegment>): Promise<number> {
    if (!this.db) {
      return Promise.reject(new Error(DB_NOT_INITIALIZED));
    }
    return this.db.transcriptSegments.update(segmentId, update);
  }

  deleteTranscript(transcriptId: number): Promise<void> {
    if (!this.db) {
      return Promise.reject(new Error(DB_NOT_INITIALIZED));
    }
    return this.db.transcripts.delete(transcriptId);
  }

  async deleteDatabase(userId?: string): Promise<void> {
    const db = this.db;
    this.db = null;
    this.userIdHash = '';
    if (db) {
      await db.close();
      return db.delete({ disableAutoOpen: true });
    }
    if (userId) {
      return Dexie.delete(userId);
    }
  }

  private async _getUserHash(userId: string): Promise<string> {
    const msgBuffer = new TextEncoder().encode(userId);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((h) => h.toString(16).padStart(2, '0')).join('');
  }

 }
