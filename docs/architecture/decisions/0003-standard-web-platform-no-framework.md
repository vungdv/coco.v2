# ADR-0003: Use the standard web platform with no UI framework

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

A framework adds its own syntax and lifecycle that every new developer must learn. The app is small: about 1,100 lines of UI in coco. What should the UI be built on?

## Considered Options

- HTML, CSS, JavaScript and Custom Elements (Web Components).
- Keep Vue 3.
- Another framework (React, Lit, Svelte).

## Decision Outcome

Chosen option: **the standard platform only**. Native `<dialog>`, `<form>` and `<template>` cover the screens, and stores are `EventTarget`s. See Q-MNT-3.

### Consequences

- Good: no framework syntax to learn; code reads the way the browser runs it.
- Bad: keyed list updates and similar helpers are written in this repo (`shared/dom`).
