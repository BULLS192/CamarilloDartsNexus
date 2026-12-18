import assert from 'node:assert/strict';
import { canAccess } from '../src/match-center-policy.js';
const cases = [
  [
    "public published",
    [],
    "public.view",
    {
      "published": true
    },
    null,
    true
  ],
  [
    "public draft",
    [],
    "public.view",
    {
      "published": false
    },
    null,
    false
  ],
  [
    "manager cannot approve",
    [
      {
        "role": "manager",
        "scope": "organization",
        "organizationId": "scd",
        "personId": "u",
        "active": true
      }
    ],
    "payout.approve",
    {
      "organizationId": "scd"
    },
    "u",
    false
  ],
  [
    "manager board",
    [
      {
        "role": "manager",
        "scope": "organization",
        "organizationId": "scd",
        "personId": "u",
        "active": true
      }
    ],
    "board.assign",
    {
      "organizationId": "scd"
    },
    "u",
    true
  ],
  [
    "cross org",
    [
      {
        "role": "director",
        "scope": "organization",
        "organizationId": "scd",
        "personId": "u",
        "active": true
      }
    ],
    "payout.approve",
    {
      "organizationId": "tdt"
    },
    "u",
    false
  ],
  [
    "director scoped mode",
    [
      {
        "role": "director",
        "scope": "organization",
        "organizationId": "scd",
        "personId": "u",
        "active": true,
        "mode": "league"
      }
    ],
    "competition.configure",
    {
      "organizationId": "scd",
      "mode": "tournament"
    },
    "u",
    false
  ],
  [
    "captain other team",
    [
      {
        "role": "captain",
        "scope": "team",
        "organizationId": "scd",
        "competitionId": "c",
        "teamId": "a",
        "personId": "u",
        "active": true
      }
    ],
    "lineup.submit",
    {
      "organizationId": "scd",
      "competitionId": "c",
      "teamId": "b"
    },
    "u",
    false
  ],
  [
    "player other match",
    [
      {
        "role": "player",
        "scope": "self",
        "organizationId": "scd",
        "personId": "u",
        "active": true
      }
    ],
    "score.submit",
    {
      "organizationId": "scd",
      "authorizedScorerIds": [
        "v"
      ]
    },
    "u",
    false
  ],
  [
    "player authorized",
    [
      {
        "role": "player",
        "scope": "self",
        "organizationId": "scd",
        "personId": "u",
        "active": true
      }
    ],
    "score.submit",
    {
      "organizationId": "scd",
      "authorizedScorerIds": [
        "u"
      ]
    },
    "u",
    true
  ],
  [
    "owner global",
    [
      {
        "role": "owner",
        "scope": "platform",
        "personId": "u",
        "active": true
      }
    ],
    "payout.approve",
    {
      "organizationId": "tdt"
    },
    "u",
    true
  ],
  [
    "wrong subject",
    [
      {
        "role": "owner",
        "scope": "platform",
        "personId": "v",
        "active": true
      }
    ],
    "payout.approve",
    {
      "organizationId": "tdt"
    },
    "u",
    false
  ],
  [
    "inactive",
    [
      {
        "role": "director",
        "scope": "organization",
        "organizationId": "scd",
        "personId": "u",
        "active": false
      }
    ],
    "payout.approve",
    {
      "organizationId": "scd"
    },
    "u",
    false
  ]
];
for (const [name, assignments, action, target, personId, expected] of cases) assert.equal(canAccess({assignments,action,target,personId}),expected,name);
console.log(`${cases.length} Match Center policy cases passed`);
