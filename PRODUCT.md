# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Used on a desktop PC and on a phone browser: the owner's phone is a first-class screen, not an afterthought.)

## Users

The owner of a small wireless ISP (WISP), alone. Two situations:

- **At a desk** (office or home PC): watching the network, adding and setting up devices, checking customers and money.
- **On the phone**, often at the tower or on the road: a quick look at what is down and who it affects, and opening one device.

No technicians or office staff use it today. (The app has admin / technician / viewer accounts, but the owner is the user to design for.)

## Product Purpose

One place to see the state of the towers and the customers, offline, on the ISP's own network. Success: the owner opens it and within seconds knows the overall picture, the state of each tower, and the state of the customers (who is online, who is affected by a fault, whose signal is weak).

The first thing the owner wants on opening it, in his words: "overview and the tower state and customer state".

## Positioning

Built for a 1 to 3 tower WISP with fewer than 500 subscribers, run by one person, on the gear such ISPs actually use (MikroTik, Ubiquiti airOS, Mimosa, Cisco switches, TP-Link, EPON/GPON OLTs and ONUs) and the SAS 4 RADIUS billing system common in Iraq. It works without internet, reads devices without changing them unless the owner switches writing on, and ties devices to customers (which customers sit behind which sector or ONU).

## Operating Context

- Runs as a portable Windows app (Node.js) on the ISP's LAN, often reached through a VPN to the towers. No internet needed at runtime; no external CDN, fonts or telemetry.
- Reads devices over the MikroTik API, SNMP, SSH/Telnet and the radios' own web logins; reads subscribers from SAS 4.
- Owner workflows in the app: Overview (status board), Monitoring (device cards, live readings), Topology (who connects to whom, neighbour scan), Alerts, Add Device (3 steps), Set up a device (new MikroTik by MAC address, radio templates), SAS (subscribers), Finance (estimates from plan prices), Settings.
- Customers are told about outages through the owner's own WhatsApp (TowerDesk prepares the text; it never sends anything itself).
- A GNS3 test lab and a "Lab data" mode exist for trying changes without touching real towers.

## Capabilities and Constraints

- Read-only by default. Writing to devices (radio setup, new router setup) is off until an admin switches it on, and every write has an undo or a preview.
- Never show passwords or SNMP communities in the UI or logs.
- Numbers shown to the owner are rounded and in plain units (no "13.111%").
- Device type, connection method and name are detected, not typed by hand.
- Currencies: IQD and USD.
- Undecided: whether technicians or office staff will use it later.

## Brand Commitments

- Name: TowerDesk.
- Plain, short wording; no technical jargon where a plain word works.
- Current look (chosen by the owner, Nov 2026): "control room" (Design A) in `public/control-room.css` on top of `public/app.css`; the owner disliked the earlier look as "AI-built". A second look, Design B ("Blueprint"), is selectable.

## Evidence on Hand

- Real data lives only on the owner's PC; the repository holds a demo data set (`src/demo.js`) and a lab data set. No real customer names, testimonials or figures may be invented for screens or copy.

## Product Principles

1. Problems first: what is down, and who it affects, before anything that is fine.
2. Towers and customers together: a device is shown with the customers behind it.
3. Safe by default: look before you change; nothing is written to a device without a preview and a way back.
4. Works where the owner is: as usable on a phone at the tower as on the office PC.
5. Arabic first: Arabic, right to left, must read as well as English.

## Accessibility & Inclusion

- Arabic is the main reading language: every screen must work fully right to left, with Arabic text that fits (no clipped labels).
- English and Arabic, dark and light theme, keyboard use, and phone width are all required (from the project's definition of done).
