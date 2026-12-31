import { CONDITIONS, type Choice } from '../../../../worker/intake/lists';

// The answers drawn as tap choices. The server keeps accepting free text for these three, because
// Intakes saved before the choices existed hold whatever was typed. `value` is what gets saved and
// read back later on the Patient Record, so it has to make sense without the question beside it.
type Answer = { value: string; label: string };

export const BRUSHING: Answer[] = [
    { value: 'Never', label: 'Never' },
    { value: 'Once a day', label: 'Once a day' },
    { value: 'Twice a day', label: '2× a day' },
    { value: 'More than twice a day', label: 'More' },
];

export const FLOSSING: Answer[] = [
    { value: 'Never', label: 'Never' },
    { value: 'Sometimes', label: 'Sometimes' },
    { value: 'Daily', label: 'Daily' },
];

export const RELATIONSHIPS: Answer[] = [
    { value: 'Mother', label: 'Mother' },
    { value: 'Father', label: 'Father' },
    { value: 'Grandparent', label: 'Grandparent' },
];

// A relationship that none of the choices match, such as "Aunt", belongs in the Other box.
export const isOtherRelationship = (relationship: string) =>
    relationship !== '' && !RELATIONSHIPS.some((r) => r.value === relationship);

// The canvas (intake-phone-conditions) leaves out Skin rash and Stroke. Both are on the paper form,
// so they are placed here. test/intake.test.ts checks that every condition is in exactly one group.
const GROUPS: [heading: string, keys: string[]][] = [
    [
        'Heart and blood',
        [
            'anemia', 'artificial-heart-valves', 'blood-diseases', 'circulatory-problems', 'heart-murmur', 'heart-problems',
            'hemophilia', 'high-blood-pressure', 'mitral-valve-prolapse', 'pacemaker', 'rheumatic-fever',
        ],
    ],
    ['Breathing', ['asthma', 'persistent-cough', 'cough-up-blood', 'respiratory-disease', 'shortness-of-breath', 'tuberculosis']],
    ['Infections', ['hiv-aids', 'hepatitis', 'scarlet-fever', 'tonsillitis', 'venereal-disease']],
    ['Brain and nerves', ['epilepsy', 'fainting', 'headaches', 'nervous-problems', 'psychiatric-care', 'stroke']],
    [
        'Body',
        [
            'arthritis', 'artificial-joints', 'back-problems', 'cancer', 'diabetes', 'glaucoma', 'jaw-pain', 'kidney-disease',
            'liver-disease', 'skin-rash', 'swelling-feet-ankles', 'thyroid-problems', 'ulcer',
        ],
    ],
    ['Treatments and habits', ['chemical-dependency', 'chemotherapy', 'cortisone-treatments', 'radiation-treatment', 'tobacco-habits']],
];

export const CONDITION_GROUPS: { heading: string; items: Choice[] }[] = GROUPS.map(([heading, keys]) => ({
    heading,
    items: CONDITIONS.filter((c) => keys.includes(c.key)),
}));
