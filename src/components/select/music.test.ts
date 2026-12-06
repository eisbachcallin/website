import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { describe, it } from 'node:test'
import {
  CHARACTER_TRACKS,
  RAVE_TRACK,
  TRACKS,
  isTrackId,
  trackFor,
} from '../../config/music.ts'
import { CHARACTER_IDS, SECRET_ID, type BuddyId } from './types.ts'

// The tracks in src/config/music.ts (played by src/lib/audio.ts).
describe('music registry', () => {
  it('gives every resident and the secret one a track', () => {
    const everyone: BuddyId[] = [...CHARACTER_IDS, SECRET_ID]
    for (const id of everyone) {
      const track = trackFor(id)
      assert.ok(track && isTrackId(track), `${id} has no track`)
      assert.equal(track, CHARACTER_TRACKS[id])
    }
  })

  it('maps the agreed tracks', () => {
    assert.equal(trackFor('datboi'), 'feel2')
    assert.equal(trackFor('miso'), 'breathe')
    assert.equal(trackFor('nobody'), 'boom')
    assert.equal(RAVE_TRACK, 'breathe')
  })

  it('knows nothing about unknown ids', () => {
    assert.equal(trackFor('someone'), null)
    assert.equal(trackFor('toString'), null)
    assert.equal(isTrackId('nope'), false)
  })

  it('never lifts a track above the 50 % ceiling, and the files exist', () => {
    for (const [id, track] of Object.entries(TRACKS)) {
      assert.ok(track.trim > 0 && track.trim <= 1, `${id} trim`)
      assert.ok(existsSync(`public${track.src}`), `${id}: public${track.src}`)
    }
  })
})
