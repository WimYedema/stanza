---
keimeno-format: 1
title: "Contract Principles"
---

<!-- keimeno: #p09ds0hyd2 -->
# Contract Principles

<!-- keimeno: #49d3aekqm7 -->
## Purpose

A contract is what one component offers another: the names in a package's `index.ts`, or the messages of a protocol file (ADR 0174). These principles say what a good one looks like. The architect judges each new or changed contract against them, and a Contract task says where it departs from one, and why.

They aim at three things: a contract that is quick to read, easy to test, and hard to use wrongly. Where these pull apart, hard to use wrongly wins. A few more names, each with one meaning, are better than one general name that must be used with care.

<!-- keimeno: #5gv9wa7k7e -->
## Principles

<!-- keimeno: #kgkf4tqt5b -->
### 1. Offer only what another component uses now

A name enters the contract when another component needs it, and leaves when none does. Nothing is offered for later, or only for the package's own tests. When in doubt, leave it out: adding a name later is easy, and taking one away means changing everyone who came to use it.

*Why:* every name is something to read, to keep and to test. When these principles were written, about 150 of the 572 names of `core` were used in no other package's source.

<!-- keimeno: #chja40j97v -->
### 2. Say it in the words of the domain, one purpose each

A function answers one question or makes one change, and its name says which: "remove this record", not "update with these options". A general form is made when three real uses have the same rules, not when two look alike.

*Why:* a general function moves the rules to its callers, and each caller can get them wrong in its own way.

<!-- keimeno: #rynexgn32x -->
### 3. Make wrong use fail to compile

- Cases that exclude each other are a union with a `type` or `kind`, not optional fields that must not be set together.
- No boolean parameter that changes what a function does: two functions, or a named choice.
- At most three parameters, and no two of the same type side by side. Beyond that, one object with named fields.
- What a caller must think about is required. A default is only for what is right for nearly every caller.

*Why:* `stanzaExtensions` in `editor` has 16 parameters, 14 of them with a default or optional. A caller that forgets one gets an editor that quietly does less.

<!-- keimeno: #nz8z4btw2m -->
### 4. Name a thing by its identity, not by its place

A record is named by its key, a block by its ID, a style by its name. A position is used only for what has no identity, and then together with something that shows the position is still right.

*Why:* the data editor asks for "the record at place 3". If the file changed in between, place 3 is another record, and the edit goes to the wrong one without an error.

<!-- keimeno: #4thtgh0ggv -->
### 5. Plain data in, plain data out

A contract passes read-only values and returns new ones. The clock, chance, files and Git are given by the caller, as `ProjectStorage` and the `generate` of a new key are. No type of a library, such as ProseMirror or `docx`, is part of a contract, except in `editor`, whose subject it is.

*Why:* such a function is tested with a value and an expected value, with nothing to set up. It also keeps the output deterministic.

<!-- keimeno: #cf0te36hm2 -->
### 6. Expected failure is part of the answer

What can go wrong in ordinary use comes back as a result that the caller must look at, with a message that a person can act on, as `RecordEdit` does. An exception is for a fault in the program, or for a port whose file cannot be read. A failed edit changes nothing. Data from outside, a file or a message, is checked once, where it comes in.

*Why:* a forgotten `catch` shows up in use; a result that was not looked at shows up when compiling.

<!-- keimeno: #ed39s877dk -->
### 7. No order to remember

A caller does not need to know what to call first, or what was called before. When a step needs the result of another, it takes that result as its input.

*Why:* an order that is only in a comment is found by breaking it.

<!-- keimeno: #3q4egtf212 -->
### 8. The tests are the examples

Each function or message of a contract has a test through the contract, not past it: one ordinary use, each way it refuses, and the edge that is easiest to get wrong. A port with more than one implementation has one set of tests that all of them pass, the one for tests in memory included.

*Why:* the tests show the next reader how to use it. A contract that is hard to test this way is too large, or breaks principle 5.

<!-- keimeno: #kpnbad5532 -->
### 9. Settle the shape first, and start strict

The shape is the names, the types and who gives what to whom. It is settled before anything is built on it, by writing the calls of the items that need it. The constraints on the values start strict and are loosened when an item needs it.

- A rule that will not change is part of the shape, as a type (3). A rule that may change, such as which values a field allows, is checked when it is called, and the refusal says why (6).
- Accepting more is safe for the callers there are. Accepting less, or answering with something new, is not: that is a change of meaning (10).

*Why:* a constraint is changed in one place, a shape in every caller.

<!-- keimeno: #5d92sa5pk8 -->
### 10. Change it in the open

A change of meaning gets a new name or a new type, so that every caller stops compiling and is looked at. The old form goes in the same pull request, since all callers are in this repository.

*Why:* the same name with another meaning passes every check and is wrong only in use.

<!-- keimeno: #rcvtrntape -->
## When a contract is done

A contract is done when nobody needs to read the code behind it to know what it does. The names, the types and the comments say what it does, what it accepts, what comes back when it fails, and what cannot be seen from a type, such as a unit or whether a count starts at 1.

This can be tried. Someone who has not seen the code, an agent with only the contract, writes the calls that the item needs and says what each returns. Each question they have, and each wrong guess, is a fault in the contract, not in the reader. A Contract task does this before its Build tasks start.

<!-- keimeno: #5c129gfmkg -->
## Before a contract is added or changed

1. Which component needs it now, and for which item?
1. Which of its rules may change, and are those outside its shape?
1. What is the easiest way to use it wrongly, and what stops that?
1. What does the caller get when it fails?
1. Can it be tested with plain values?

<!-- keimeno: #gg0cpwqt3b -->
## An example: changing a record

B-466 needs the edits of records that the data editor makes. As they are:

```ts
editRecordValue(text, file, place, field, value); // place: a number, counted from 1
```

By these principles, as a sketch for the ADR of B-466 to decide:

```ts
setRecordField(file, { record: 'B-466', field: 'size', value: 'M' });
// { ok: true, text } or { ok: false, message: 'There is no record B-466 in backlog.' }
```

The record is named by its key (4), the values have names (3), and a key that does not exist is an answer and not a wrong edit (6). There is no general `updateRecords(file, changes, options)` beside it (2).

<!-- keimeno: #y88revdjt9 -->
## What checks them

Most of these need judgement: the architect applies them to each Contract task and in review. Three can be checked by a script. The names that no other component uses (1) can be listed, with the types that a used name needs left out of the list. The number of parameters and the boolean ones (3) can be a lint rule for what an `index.ts` offers. The names without a comment can be listed: 146 of the 572 of `core` when this was written.

Contracts that existed before these principles are not rewritten for them. They are brought in line when a task changes them.
