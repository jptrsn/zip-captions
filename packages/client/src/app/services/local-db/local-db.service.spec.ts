import { TestBed } from '@angular/core/testing';
import Dexie from 'dexie';
import { firstValueFrom, from } from 'rxjs';
import { LocalDbService } from './local-db.service';

describe('LocalDbService', () => {
  let service: LocalDbService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LocalDbService);
  });

  afterEach(() => jest.restoreAllMocks());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('returns empty observables and rejects writes before init() is called', async () => {
    expect(await firstValueFrom(from(service.listTranscripts()))).toEqual([]);
    expect(await firstValueFrom(from(service.getTranscriptSegments(1)))).toEqual([]);
    expect(await firstValueFrom(from(service.getTranscriptById(1)))).toBeUndefined();

    await expect(service.createTranscript('Test')).rejects.toThrow('Transcript database is not initialized');
    await expect(
      service.createTranscriptSegment({ transcriptId: 1, text: 'hi', start: new Date(), end: new Date() })
    ).rejects.toThrow('Transcript database is not initialized');
    await expect(service.updateTranscript(1, { title: 'Updated' })).rejects.toThrow('Transcript database is not initialized');
    await expect(service.updateTranscriptSegment(1, { text: 'Updated' })).rejects.toThrow('Transcript database is not initialized');
    await expect(service.deleteTranscript(1)).rejects.toThrow('Transcript database is not initialized');
  });

  it('deletes the named per-user database via Dexie.delete when not currently initialized', async () => {
    const deleteSpy = jest.spyOn(Dexie, 'delete').mockResolvedValue(undefined);

    await service.deleteDatabase('user-123');

    expect(deleteSpy).toHaveBeenCalledWith('user-123');
  });
});
