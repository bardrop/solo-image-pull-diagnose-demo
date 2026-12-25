# solo-image-pull-diagnose-demo

A small demo for the problem in [hiero-ledger/solo#6371](https://github.com/hiero-ledger/solo/issues/6371): an image pull that fails behind a TLS-inspecting proxy is treated as recoverable, so Solo polls for 15 minutes and shows no reason.

This is **not** a fix and **not** Solo code. The issue is assigned to the Solo team. It is a standalone model of the behaviour the issue asks for, built from the public issue text.

## What it does
- Sorts an image-pull waiting message into `auth-or-missing`, `proxy-tls-network` or `unknown`.
- Treats proxy, TLS and network failures (`x509`, `tls: failed to verify certificate`, `proxyconnect tcp`, `i/o timeout`, `no such host`, `failed to do request`) as fatal, like the auth and not-found ones.
- Builds one message with pod, container, image, registry host, Kubernetes reason, the raw message and a proxy / custom-CA hint.
- Keeps the waiting message in the container summary.
- Shows the 3-strike streak: fatal at poll 3 instead of poll 900.

## Run
```
node --test
```
Node 20 or newer, no dependencies. 9 tests.

## What it does not do
- It does not touch a cluster, Solo or any live system.
- It does not change `PodCreationFailedSoloError`. That part of the issue needs the Solo code base.
