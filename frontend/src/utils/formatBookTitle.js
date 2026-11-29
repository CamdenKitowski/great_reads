const minorWords = new Set('a an and as at but by for from in nor of on or the to with'.split(' '));

export function formatBookTitle(title = '') {
    const words = [...title.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu)];
    let end = 0;
    let formatted = '';
    for (const [index, match] of words.entries()) {
        const word = match[0];
        const separator = title.slice(end, match.index);
        const startsPhrase = index === 0 || /[:!?—–]/u.test(separator);
        let display = word;
        if (!/\p{Lu}/u.test(word.slice(1))) {
            display = !startsPhrase && index < words.length - 1 && minorWords.has(word.toLowerCase())
                ? word.toLowerCase()
                : word.replace(/^\p{Ll}/u, letter => letter.toUpperCase());
        }
        formatted += separator + display;
        end = match.index + word.length;
    }
    return formatted + title.slice(end);
}
