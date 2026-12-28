> ⚠️ **Spoilers.** This file describes a creature's behaviour.

# Chime-Shell Grazer (`basin_chime_shell`)

The first harmless animal. It lives in the `arrival_basin` and later in the `silent_city`, and its
echo is the evidence in `basin_chime_shell_echo`.

---

## 1. Behaviour

Peaceful: no combat, no health, no chasing, and it never blocks a narrow way.

- **Where:** three of them, each on its own ground, on the floor of the breathing cave at the end of the long
  strand, around `[105, 0.7, -56]`. They keep to dry rock, away from the water and from steep slopes.
- **Grazing:** a few seconds of slow gliding (at most 0.34 m a second), then a longer pause in which it sweeps the
  rock with its mouth.
- **Shutting:** it lets its shells down on the rock when somebody comes within 3.5 m, or within 6 m in a hurry.
  An alarm from another animal, a loud noise or a whistle that sounds like a warning does the same.
- **Ringing:** the shells ring as they meet the rock, at most once every 8 seconds, and the edge of its foot
  is lit for 5.5 seconds. It also rings by itself every minute or two, for any other whistle, and for
  whoever has just scanned one.
- **Getting up again:** when they are 4.5 m away, or after 5 seconds of keeping still. It rewards calm people.

The numbers are in `src/wildlife/ringer.ts`.

---

## 2. Look

- **Shape (`0.6 m` long, `0.25 m` high):** three ringed shells, one behind the other, each with a hole at the top.
  Under them one broad soft foot with a ruffled frill, and in front a blunt head with a wide lip and an eye on
  each of two stalks. When it is shut, only the shells are to be seen.
- **Colour:** slate and brown rings, worn salt-pale at the top and along the ribs (`#C9CCB9`). A dark foot
  (`#2B3A4C`). The frill and the inner lip of the shells are pale citron (`#DADC8D`), which is what glows.

The body is made in `src/wildlife/ringer-body.ts`.
