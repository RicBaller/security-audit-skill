<?php

namespace Harbour;

use Harbour\Articles\ArticleListener;

final class Events
{
    private const LISTENERS = [
        'article.live' => [ArticleListener::class],
    ];

    public function __construct(private Container $container)
    {
    }

    public function emit(string $name, array $payload): void
    {
        foreach (self::LISTENERS[$name] ?? [] as $listener) {
            $this->container->get($listener)->handle($payload);
        }
    }
}
