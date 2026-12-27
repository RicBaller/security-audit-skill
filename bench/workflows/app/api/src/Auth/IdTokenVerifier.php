<?php

namespace Harbour\Auth;

interface IdTokenVerifier
{
    /**
     * Checks signature, issuer, audience, expiry, and nonce.
     *
     * @return array{sub: string, name: string}
     */
    public function verify(string $idToken, string $nonce): array;
}
