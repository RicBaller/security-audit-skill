<?php

namespace Harbour;

interface Container
{
    public function get(string $class): object;
}
