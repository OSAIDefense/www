import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatChamberHeading,
  formatStateRole,
  matchStateDistrict,
  normalizeDistrictKey,
  normalizeParty,
  parseCensusGeographies,
  parseCsv,
  parseOfficesFromYaml,
  parseStateOfficialsCsv,
  pickEmail,
  pickOffice,
  pickOfficialWebsite,
  pickPhone,
} from '../lib/state-officials.mjs';

describe('parseCsv', () => {
  it('parses quoted commas, escaped quotes, empty fields, BOM, and CRLF', () => {
    const csv = [
      '\uFEFFname,current_party,district_address,links,notes',
      '"Smith, Jane",Democratic,"163 W. 125th St., Suite 912, New York, NY 10027",https://example.gov,"Said ""hello"""',
      'John Doe,Republican,,,',
      '',
    ].join('\r\n');

    const rows = parseCsv(csv);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[0], {
      name: 'Smith, Jane',
      current_party: 'Democratic',
      district_address: '163 W. 125th St., Suite 912, New York, NY 10027',
      links: 'https://example.gov',
      notes: 'Said "hello"',
    });
    assert.deepEqual(rows[1], {
      name: 'John Doe',
      current_party: 'Republican',
      district_address: '',
      links: '',
      notes: '',
    });
  });

  it('handles embedded newlines inside quoted fields', () => {
    const csv = 'name,capitol_address\n"Ada Lovelace","Room 101\nState Capitol\nDenver, CO 80203"\n';
    const rows = parseCsv(csv);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, 'Ada Lovelace');
    assert.equal(pickOffice(rows[0]), 'Room 101 State Capitol Denver, CO 80203');
  });
});

describe('contact and party helpers', () => {
  it('prefers capitol_voice over district_voice and handles missing phones', () => {
    assert.equal(pickPhone({ capitol_voice: '405-555-0100', district_voice: '405-555-0199' }), '405-555-0100');
    assert.equal(pickPhone({ capitol_voice: '', district_voice: '212-222-7315' }), '212-222-7315');
    assert.equal(pickPhone({ capitol_voice: '  ', district_voice: '' }), undefined);
  });

  it('prefers capitol_address over district_address', () => {
    assert.equal(
      pickOffice({ capitol_address: 'Room 412, State Capitol', district_address: '100 Main St' }),
      'Room 412, State Capitol',
    );
    assert.equal(pickOffice({ capitol_address: '', district_address: '245 W. 104th St., New York, NY 10025' }), '245 W. 104th St., New York, NY 10025');
    assert.equal(pickOffice({ capitol_address: '', district_address: '' }), undefined);
  });

  it('extracts valid email addresses and rejects malformed values', () => {
    assert.equal(pickEmail({ email: 'carri.hicks@oksenate.gov' }), 'carri.hicks@oksenate.gov');
    assert.equal(pickEmail({ email: 'not-an-email; valid@leg.ne.gov' }), 'valid@leg.ne.gov');
    assert.equal(pickEmail({ email: '' }), undefined);
    assert.equal(pickEmail({ email: 'invalid' }), undefined);
  });

  it('selects official .gov and member-specific URLs over campaign sites and generic indexes', () => {
    assert.equal(
      pickOfficialWebsite('https://brianneknadeau.com/;https://dccouncil.gov/council/brianne-nadeau/;https://dccouncil.us/council/brianne-nadeau/'),
      'https://dccouncil.gov/council/brianne-nadeau/',
    );
    assert.equal(
      pickOfficialWebsite('https://www.nysenate.gov/senators-committees;https://www.nysenate.gov/senators/cordell-cleare'),
      'https://www.nysenate.gov/senators/cordell-cleare',
    );
    assert.equal(
      pickOfficialWebsite('https://assembly.state.ny.us/mem/?sh=email;https://nyassembly.gov/mem/Al-Stirpe'),
      'https://nyassembly.gov/mem/Al-Stirpe',
    );
    assert.equal(pickOfficialWebsite('https://example.org/bio'), 'https://example.org/bio');
    assert.equal(pickOfficialWebsite('not-a-url; ftp://bad.example'), undefined);
  });

  it('normalizes standard and fusion party labels while keeping Nonpartisan and territorial parties', () => {
    assert.equal(normalizeParty('Republican'), 'R');
    assert.equal(normalizeParty('Republican/Conservative'), 'R');
    assert.equal(normalizeParty('Democratic'), 'D');
    assert.equal(normalizeParty('Democratic-Farmer-Labor'), 'D');
    assert.equal(normalizeParty('Democratic/Working Families'), 'D');
    assert.equal(normalizeParty('Independent'), 'I');
    assert.equal(normalizeParty('Nonpartisan'), 'Nonpartisan');
    assert.equal(normalizeParty('Partido Nuevo Progresista'), 'Partido Nuevo Progresista');
    assert.equal(normalizeParty(''), '');
  });
});

describe('district normalization and matching', () => {
  it('normalizes numeric, leading-zero, alphanumeric, and named Census and Open States districts identically', () => {
    assert.equal(normalizeDistrictKey('State Senate District 40'), normalizeDistrictKey('40'));
    assert.equal(normalizeDistrictKey('State House District 100'), normalizeDistrictKey('100'));
    assert.equal(normalizeDistrictKey('Assembly District 01'), normalizeDistrictKey('1'));
    assert.equal(normalizeDistrictKey('Legislative (Senate) District 7'), normalizeDistrictKey('7'));
    assert.equal(normalizeDistrictKey('Delegate District 1'), normalizeDistrictKey('1'));
    assert.equal(normalizeDistrictKey('State Representative District 12'), normalizeDistrictKey('12'));
    assert.equal(normalizeDistrictKey('State Senate District A'), normalizeDistrictKey('A'));
    assert.equal(normalizeDistrictKey('State House District 10A'), normalizeDistrictKey('10A'));
    assert.equal(normalizeDistrictKey('State Legislative Subdistrict 37B'), normalizeDistrictKey('37B'));
    assert.equal(normalizeDistrictKey('State House District Belknap 01'), normalizeDistrictKey('Belknap 1'));
    assert.equal(
      normalizeDistrictKey('Berkshire-Hampden-Franklin-Hampshire District'),
      normalizeDistrictKey('Berkshire, Hampden, Franklin and Hampshire'),
    );
    assert.equal(normalizeDistrictKey('Third Suffolk District'), normalizeDistrictKey('3rd Suffolk'));
    assert.equal(normalizeDistrictKey('8th Suffolk District'), normalizeDistrictKey('8th Suffolk'));
    assert.equal(normalizeDistrictKey('Addison Senatorial District'), normalizeDistrictKey('Addison'));
    assert.equal(normalizeDistrictKey('Chittenden South East Senatorial District'), normalizeDistrictKey('Chittenden Southeast'));
    assert.equal(normalizeDistrictKey('Addison-1 State House District'), normalizeDistrictKey('Addison-1'));
    assert.equal(normalizeDistrictKey('Ward 2'), normalizeDistrictKey('Ward 2'));
    assert.equal(normalizeDistrictKey('State Senate District not defined'), '');
  });

  it('matches Nebraska unicameral legislature rows under upper chamber', () => {
    const csv = [
      'name,current_party,current_district,current_chamber,email,links,capitol_address,capitol_voice,district_address,district_voice',
      'Dunixi Guereca,Nonpartisan,7,legislature,dguereca@leg.ne.gov,https://nebraskalegislature.gov/senators/landing-pages/index.php?District=7,,,,',
      'Terrell McKinney,Nonpartisan,11,legislature,terrell.mckinney@leg.ne.gov,https://nebraskalegislature.gov/senators/landing-pages/index.php?District=11,,,,',
    ].join('\n');

    const dir = parseStateOfficialsCsv(csv);
    assert.equal(dir.count, 2);
    const hits = matchStateDistrict(dir, 'upper', 'State Senate District 7');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].name, 'Dunixi Guereca');
    assert.equal(hits[0].party, 'Nonpartisan');
    assert.equal(hits[0].phone, undefined);
  });

  it('supports multi-member districts and Idaho Seat A/B sub-seat fallback', () => {
    const multiCsv = [
      'name,current_party,current_district,current_chamber,email,links,capitol_address,capitol_voice,district_address,district_voice',
      'Zoe Rep,Democratic,12,lower,zoe@example.gov,https://example.gov/zoe,,,,',
      'Alex Rep,Republican,12,lower,alex@example.gov,https://example.gov/alex,,,,',
    ].join('\n');
    const multiDir = parseStateOfficialsCsv(multiCsv);
    const multiHits = matchStateDistrict(multiDir, 'lower', 'State House District 12');
    assert.deepEqual(
      multiHits.map((m) => m.name),
      ['Alex Rep', 'Zoe Rep'],
    );

    const idahoCsv = [
      'name,current_party,current_district,current_chamber,email,links,capitol_address,capitol_voice,district_address,district_voice',
      'Seat A Rep,Republican,7A,lower,a@legislature.idaho.gov,https://legislature.idaho.gov/a,,,,',
      'Seat B Rep,Republican,7B,lower,b@legislature.idaho.gov,https://legislature.idaho.gov/b,,,,',
    ].join('\n');
    const idahoDir = parseStateOfficialsCsv(idahoCsv);
    const idahoHits = matchStateDistrict(idahoDir, 'lower', 'State House District 7');
    assert.deepEqual(
      idahoHits.map((m) => `${m.district}:${m.name}`),
      ['7A:Seat A Rep', '7B:Seat B Rep'],
    );
  });

  it('returns an empty array gracefully for vacant seats, undefined directories, or missing phones', () => {
    const csv = [
      'name,current_party,current_district,current_chamber,email,links,capitol_address,capitol_voice,district_address,district_voice',
      'Carri Hicks,Democratic,40,upper,carri.hicks@oksenate.gov,https://oksenate.gov/senators/carri-hicks,,,,',
    ].join('\n');
    const dir = parseStateOfficialsCsv(csv);

    assert.deepEqual(matchStateDistrict(dir, 'upper', 'State Senate District 24'), []);
    assert.deepEqual(matchStateDistrict(undefined, 'upper', 'State Senate District 40'), []);
    const matched = matchStateDistrict(dir, 'upper', 'State Senate District 40');
    assert.equal(matched.length, 1);
    assert.equal(matched[0].phone, undefined);
    assert.equal(matched[0].office, undefined);
    assert.equal(matched[0].email, 'carri.hicks@oksenate.gov');
  });
});

describe('role and chamber formatting', () => {
  it('formats jurisdiction-specific roles and chamber headings cleanly', () => {
    assert.equal(formatStateRole('OK', 'Oklahoma', 'upper', 'State Senate District 40', '40'), 'State Senator, Oklahoma District 40');
    assert.equal(formatStateRole('NY', 'New York', 'lower', 'Assembly District 69', '69'), 'State Assemblymember, New York District 69');
    assert.equal(formatStateRole('MD', 'Maryland', 'lower', 'State Legislative Subdistrict 37B', '37B'), 'State Delegate, Maryland District 37B');
    assert.equal(formatStateRole('MA', 'Massachusetts', 'upper', 'Third Suffolk District', 'Third Suffolk'), 'State Senator, Third Suffolk');
    assert.equal(formatStateRole('NE', 'Nebraska', 'upper', 'State Senate District 7', '7'), 'State Senator, Nebraska District 7');
    assert.equal(formatStateRole('DC', 'District of Columbia', 'upper', 'Ward 2', 'Ward 2'), 'DC Councilmember, Ward 2');
    assert.equal(formatStateRole('ID', 'Idaho', 'lower', 'State House District 7', '7A'), 'State Representative, Idaho District 7A');

    assert.equal(formatChamberHeading('OK', 'upper'), 'State Senate');
    assert.equal(formatChamberHeading('OK', 'lower'), 'State House');
    assert.equal(formatChamberHeading('NY', 'lower'), 'State Assembly');
    assert.equal(formatChamberHeading('MD', 'lower'), 'House of Delegates');
    assert.equal(formatChamberHeading('NE', 'upper'), 'Nebraska Legislature (Unicameral)');
    assert.equal(formatChamberHeading('DC', 'upper'), 'Council of the District of Columbia');
  });
});

describe('parseOfficesFromYaml and office enrichment', () => {
  it('extracts capitol and district office phones and addresses from Open States YAML', () => {
    const yml = [
      'id: ocd-person/6ecf8a12-033a-41da-9b5f-3fbcf41f4841',
      'name: Carri Hicks',
      'offices:',
      '- classification: capitol',
      '  address: Room 516, 2300 N. Lincoln Blvd., Oklahoma City, OK 73105',
      '  voice: 405-521-5543',
      '- classification: district',
      "  address: '100 Main St., Oklahoma City, OK 73132'",
      '  voice: 405-555-0100',
      'links:',
      '- url: https://oksenate.gov/senators/carri-hicks',
    ].join('\n');

    const parsed = parseOfficesFromYaml(yml);
    assert.equal(parsed?.id, 'ocd-person/6ecf8a12-033a-41da-9b5f-3fbcf41f4841');
    assert.equal(parsed?.offices.length, 2);
    assert.equal(parsed?.offices[0].classification, 'capitol');
    assert.equal(parsed?.offices[0].voice, '405-521-5543');
    assert.equal(parsed?.offices[1].address, '100 Main St., Oklahoma City, OK 73132');

    const csv = [
      'id,name,current_party,current_district,current_chamber,email,links,capitol_address,capitol_voice,district_address,district_voice',
      'ocd-person/6ecf8a12-033a-41da-9b5f-3fbcf41f4841,Carri Hicks,Democratic,40,upper,carri.hicks@oksenate.gov,https://oksenate.gov/senators/carri-hicks,,,,',
    ].join('\n');
    const dir = parseStateOfficialsCsv(csv, new Map([[parsed.id, parsed.offices]]));
    const [sen] = matchStateDistrict(dir, 'upper', 'State Senate District 40');
    assert.equal(sen.phone, '405-521-5543');
    assert.equal(sen.office, 'Room 516, 2300 N. Lincoln Blvd., Oklahoma City, OK 73105');
  });
});

describe('parseCensusGeographies', () => {
  it('extracts exact federal and state districts from a Census Geocoder response', () => {
    const okPayload = {
      result: {
        addressMatches: [
          {
            matchedAddress: '6500 NORTHWEST EXPY, OKLAHOMA CITY, OK, 73132',
            geographies: {
              States: [{ STUSAB: 'OK', STATE: '40' }],
              '120th Congressional Districts': [{ GEOID: '4005', STATE: '40', NAME: 'Congressional District 5' }],
              '2026 State Legislative Districts - Upper': [{ GEOID: '40040', STATE: '40', NAME: 'State Senate District 40' }],
              '2026 State Legislative Districts - Lower': [{ GEOID: '40100', STATE: '40', NAME: 'State House District 100' }],
            },
          },
        ],
      },
    };
    assert.deepEqual(parseCensusGeographies(okPayload), {
      matchedAddress: '6500 NORTHWEST EXPY, OKLAHOMA CITY, OK, 73132',
      state: 'OK',
      cd: 'OK05',
      upper: 'State Senate District 40',
      lower: 'State House District 100',
    });

    const dcPayload = {
      result: {
        addressMatches: [
          {
            matchedAddress: '901 G ST NW, WASHINGTON, DC, 20001',
            geographies: {
              States: [{ STUSAB: 'DC', STATE: '11' }],
              '120th Congressional Districts': [{ GEOID: '1198', STATE: '11', NAME: 'Delegate District (at Large)' }],
              '2026 State Legislative Districts - Upper': [{ GEOID: '11002', STATE: '11', NAME: 'Ward 2' }],
            },
          },
        ],
      },
    };
    assert.deepEqual(parseCensusGeographies(dcPayload), {
      matchedAddress: '901 G ST NW, WASHINGTON, DC, 20001',
      state: 'DC',
      cd: 'DC00',
      upper: 'Ward 2',
      lower: null,
    });

    assert.equal(parseCensusGeographies({ result: { addressMatches: [] } }), null);
  });
});
