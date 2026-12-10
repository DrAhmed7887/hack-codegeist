/**
 * Live-UI captures (Jira Cloud, recallrouter-dev site, 2026-12-10/11, 2x DPR, 1440 CSS px viewport).
 * C1-C7 + C9: development install (fresh storage) and KAN-1 page; C8: earlier genuine KAN-1 approval
 * on the production install (cropped to the success banner only). Each capture has named view rects
 * [x, y, w] in natural px; height follows the slot aspect. Scenes keyframe between views (zoom/pan).
 * The sidebar (with its "Dev" chip) is always outside the rects.
 */
export type Rect = [number, number, number];
export type Cap = { file: string; nat: [number, number]; views: Record<string, Rect>; state: string };

export const CAPS: Record<string, Cap> = {
  C1: { file: 'captures/C1_dashboard_empty.png', nat: [2880, 1408], state: 'empty queue, Load demo batch',
    views: { wide: [660, 120, 2180], buttons: [640, 620, 1500] } },
  C2: { file: 'captures/C2_queue_loaded.png', nat: [2880, 1296], state: 'after demo batch: P1 5, P2 211, banner 216',
    views: { wide: [660, 120, 2180], banner: [640, 740, 1680] } },
  C2b: { file: 'captures/C2b_queue_first_card.png', nat: [2880, 1296], state: 'Pending 216, P1 first, first card',
    views: { list: [700, 640, 2000], card: [700, 860, 1300] } },
  C3: { file: 'captures/C3_gate_locked.png', nat: [2880, 1296], state: 'label box unticked, Approve disabled',
    views: { wide: [700, 440, 2140], gate: [700, 555, 1350], line: [700, 470, 1500] } },
  C4: { file: 'captures/C4_gate_ticked.png', nat: [2880, 1296], state: 'label box ticked, Approve enabled',
    views: { gate: [700, 555, 1350] } },
  C5: { file: 'captures/C5_weak_match.png', nat: [2880, 1296], state: 'weak match, two boxes',
    views: { wide: [700, 440, 2140], boxes: [700, 820, 1300] } },
  C6a: { file: 'captures/C6a_server_block.png', nat: [2880, 1296], state: 'server block banner',
    views: { wide: [660, 120, 2180], banner: [690, 680, 1680] } },
  C6b: { file: 'captures/C6b_audit_log.png', nat: [2880, 1296], state: 'audit log safety_block row',
    views: { log: [690, 736, 1720] } },
  C8: { file: 'captures/C8_approved_banner.png', nat: [2880, 1408], state: 'Done: Jira issue KAN-1 created',
    views: { banner: [700, 385, 1600] } },
  C9: { file: 'captures/C9_jira_issue.png', nat: [2880, 1296], state: 'KAN-1 issue page',
    views: { wide: [680, 150, 2180], body: [700, 700, 1500] } },
};

/** Real production log line (forge logs -e production, 2026-12-10T22:39:42.885Z), request id shortened. */
export const LOG_LINES = [
  'ERROR 2026-12-10T22:39:42.885Z 1e3cc2bc…',
  'TypeError: Resolver is not a constructor',
  '    at Object.resolverHandler',
  '    (webpack://recallrouter/src/forge/index.js:47:22)',
];
