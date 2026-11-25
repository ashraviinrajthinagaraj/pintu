import test from 'node:test';
import assert from 'node:assert/strict';
import { grabArea, grabLink } from '../js/grab.js';

test('a Grab link with the drop-off, where Grab runs', () => {
  assert.equal(grabLink({ lng: 116.0735, lat: 5.9804, name: 'Kota Kinabalu' }),
    'grab://open?screenType=BOOKING&dropOffLatitude=5.980400&dropOffLongitude=116.073500&dropOffKeywords=Kota%20Kinabalu');
  assert.equal(grabLink({ lng: 106.8456, lat: -6.2088 }), 'grab://open?screenType=BOOKING&dropOffLatitude=-6.208800&dropOffLongitude=106.845600');
  assert.ok(grabArea({ lng: 100.5, lat: 13.75 }), 'Bangkok');
  assert.equal(grabLink({ lng: 2.35, lat: 48.86, name: 'Paris' }), null, 'no Grab in Paris');
  assert.equal(grabLink(null), null);
});
