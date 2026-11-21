<?php

declare(strict_types=1);

namespace openvk\Web\Models\Entities;

use Parsedown;
use HTMLPurifier_Config;
use HTMLPurifier;
use HTMLPurifier_Filter;

class SecurityFilter extends HTMLPurifier_Filter
{
    public function preFilter($html, $config, $context)
    {
        $html = preg_replace_callback(
            '/<img[^>]*src\s*=\s*["\']([^"\']*)["\'][^>]*>/i',
            function ($matches) {
                $originalSrc = $matches[1];
                $src = $originalSrc;

                if (OPENVK_ROOT_CONF["openvk"]["preferences"]["notes"]["disableHotlinking"] ?? true) {
                    if (!str_contains($src, "/image.php?url=")) {
                        $src = '/image.php?url=' . base64_encode($originalSrc);
                    } /*else {
                        $src = preg_replace_callback('/(.*)\/image\.php\?url=(.*)/i', function ($matches) {
                            return base64_decode($matches[2]);
                        }, $src);
                    }*/
                }

                return str_replace($originalSrc, $src, $matches[0]);
            },
            $html
        );

        return $html;
    }
}

class Note extends Postable
{
    protected $tableName = "notes";
    public $shortName  = "note";

    public function isMarkdown(): bool
    {
        try {
            return (bool) ($this->getRecord()?->is_markdown ?? true);
        } catch (\Nette\MemberAccessException $e) {
            return true;
        }
    }

    public function setIs_markdown(bool $value = true): void
    {
        $this->stateChanges("is_markdown", (int) $value);
    }

    private function resolveSource(?string $content = null): string
    {
        $source = $content;
        if (!$source) {
            if (is_null($this->getRecord())) {
                if (isset($this->changes["source"])) {
                    $source = $this->changes["source"];
                } else {
                    throw new \LogicException("Can't render note without content set.");
                }
            } else {
                $source = $this->getRecord()->source;
            }
        }

        return $source;
    }

    protected function renderHTML(?string $content = null): string
    {
        $config = HTMLPurifier_Config::createDefault();
        $config->set("Attr.AllowedClasses", []);
        $config->set("Attr.DefaultInvalidImageAlt", "Unknown image");
        $config->set("AutoFormat.AutoParagraph", true);
        $config->set("AutoFormat.Linkify", true);
        $host = $_SERVER["HTTP_HOST"] ?? $_SERVER["SERVER_NAME"] ?? "localhost";
        $config->set("URI.Base", ovk_scheme(true) . $host . "/");
        $config->set("URI.Munge", "/away.php?xinf=%n.%m:%r&css=%p&to=%s");
        $config->set("URI.MakeAbsolute", true);
        $config->set("HTML.Doctype", "XHTML 1.1");
        $config->set("HTML.TidyLevel", "heavy");
        $config->set("HTML.AllowedElements", [
            "div",
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "p",
            "i",
            "b",
            "strong",
            "em",
            "a",
            "del",
            "ins",
            "sup",
            "sub",
            "table",
            "thead",
            "tbody",
            "tr",
            "td",
            "th",
            "img",
            "ul",
            "ol",
            "li",
            "hr",
            "br",
            "acronym",
            "blockquote",
            "cite",
            "span",
            "code",
            "pre",
        ]);
        $config->set("HTML.AllowedAttributes", [
            "table.summary",
            "table.style",
            "tr.style",
            "td.abbr",
            "td.style",
            "th.abbr",
            "th.style",
            "a.href",
            "img.src",
            "img.alt",
            "img.style",
            "div.style",
            "div.title",
            "span.class",
            "p.class",
        ]);
        $config->set("CSS.AllowedProperties", [
            "float",
            "height",
            "width",
            "max-height",
            "max-width",
            "font-weight",
            "text-align",
        ]);
        $config->set("Attr.AllowedClasses", [
            "underline",
        ]);
        $config->set('Filter.Custom', [new SecurityFilter()]);

        $purifier = new HTMLPurifier($config);
        return $purifier->purify($this->resolveSource($content));
    }

    protected function renderMarkdown(?string $content = null): string
    {
        $parser = new Parsedown();
        return $this->renderHTML($parser->text($this->resolveSource($content)));
    }

    public function getName(): string
    {
        return $this->getRecord()->name;
    }

    public function getPlainName(int $length = 40): string
    {
        $name = $this->getName();
        // strip markdown formatting that should not appear in titles
        $name = preg_replace('/^[ \t]{0,3}#{1,6}[ \t]+/', '', $name);
        $name = preg_replace('/!?\[([^\]]*)\]\([^)]*\)/', '$1', $name);
        $name = preg_replace('/[\*_~`]+/', '', $name);
        return ovk_proc_strtr(strip_tags($name), $length);
    }

    public function getPageURL(): string
    {
        return "/note" . $this->getPrettyId();
    }

    public function getPreview(int $length = 200): string
    {
        // Preview must stay cheap: list pages call this for every note, so we never
        // render the whole Markdown body here (that used to blow up on large notes).
        $source = $this->resolveSource();
        $text   = $this->isMarkdown() ? $source : strip_tags($source);
        $text   = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, "UTF-8");
        $text   = str_replace(["\r\n", "\r"], "\n", $text);

        if ($this->isMarkdown()) {
            $replacements = [
                "/```[\\s\\S]*?```/u"        => " ",
                "/`([^`]*)`/u"                => "$1",
                "/!\\[([^\\]]*)\\]\\([^)]*\\)/u" => "$1",
                "/\\[([^\\]]*)\\]\\([^)]*\\)/u"   => "$1",
                "/^\\h{0,3}#{1,6}\\h+/mu"      => "",
                "/^\\h{0,3}>\\h?/mu"           => "",
                "/^\\h{0,3}(?:[-*+]|\\d+\\.)\\h+/mu" => "",
                "/^\\h{0,3}(?:-{3,}|\\*{3,}|_{3,})\\h*$/mu" => "",
                "/[_*~`|]/u"                   => " ",
            ];
            $text = preg_replace(array_keys($replacements), array_values($replacements), $text) ?? $text;
        }

        $text = preg_replace("/\\s+/u", " ", $text) ?? $text;

        return ovk_truncate_words(trim($text), $length);
    }

    public function getText(): string
    {
        if (is_null($this->getRecord())) {
            return $this->isMarkdown() ? $this->renderMarkdown() : $this->renderHTML();
        }

        $cached = $this->getRecord()->cached_content;
        if (!$cached) {
            $cached = $this->isMarkdown() ? $this->renderMarkdown() : $this->renderHTML();
            $this->setCached_Content($cached);
            $this->save();
        }

        return $cached;
    }

    public function getSource(): string
    {
        return $this->getRecord()->source;
    }

    public function canBeViewedBy(?User $user = null, bool $allowModeration = true): bool
    {
        if ($this->isDeleted()) {
            return false;
        }

        $owner = $this->getOwner();
        if ($owner->isDeleted() && !$owner->canBeViewedBy($user, true, $allowModeration)) {
            return false;
        }

        return $owner->getPrivacyPermission('notes.read', $user, $allowModeration) && $owner->canBeViewedBy($user, true, $allowModeration);
    }

    public function toVkApiStruct(?User $user = null): object
    {
        $res = (object) [];

        $res->id            = $res->nid = $this->getVirtualId();
        $res->owner_id      = $this->getOwner()->getId();
        $res->title         = $this->getName();
        $res->text          = $this->getText();
        $res->date          = $this->getPublicationTime()->timestamp();
        $res->comments      = $this->getCommentsCount();
        $res->can_comment   = (int) $this->canBeCommentedBy($user);
        $res->view_url      = "/note" . $this->getOwner()->getId() . "_" . $this->getVirtualId();

        return $res;
    }
}
