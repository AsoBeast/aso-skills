# Security policy

## Reporting a vulnerability

Report a suspected vulnerability through a [private security advisory](https://github.com/AsoBeast/aso-skills/security/advisories/new). Do not open a public issue for it.

You can expect an acknowledgement within 72 hours. Include the skill, the command you ran, what happened and what you expected.

## In scope

- A script that sends data anywhere other than Apple's public endpoints
- A script that writes outside the file named with `--output`
- Text from a listing or a review that a skill lets an assistant follow as an instruction
- A skill that changes an AsoBeast workspace without asking first

## Out of scope

- Rate limits and outages of Apple's public endpoints
- The AsoBeast server itself, which has its own [security policy](https://github.com/AsoBeast/asobeast/security/policy)
